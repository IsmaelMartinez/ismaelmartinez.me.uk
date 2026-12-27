"""Where each circuit is on the Earth, and the plan the game drives, in metres east and north of there."""
import importlib.util, json, math, os, re, time, urllib.parse, urllib.request
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
CACHE = os.environ.get('GP_CACHE', '/tmp/grandprix-cache')
SRC = 'https://raw.githubusercontent.com/bacinger/f1-circuits/master/f1-circuits.geojson'
OVERPASS = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
AGENT = {'User-Agent': 'circuit-builder/1.0'}
FEATURE = {'kyalami': 'za-1961', 'mexico': 'mx-1962', 'interlagos': 'br-1940', 'montmelo': 'es-1991', 'imola': 'it-1953', 'monaco': 'mc-1929',
           'montreal': 'ca-1978', 'magnycours': 'fr-1960', 'silverstone': 'gb-1948', 'hockenheim': 'de-1932', 'hungaroring': 'hu-1986', 'spa': 'be-1925',
           'monza': 'it-1922', 'estoril': 'pt-1972', 'suzuka': 'jp-1962'}
ORIGIN = {'adelaide': (-34.9310, 138.6200)}
IDS = [*FEATURE, 'adelaide']

def get(url, name, data=None):
    """A download, kept in the cache. Several addresses are mirrors of one another: the public ones are often busy."""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        urls = [url] if isinstance(url, str) else url
        for k in range(150):
            try:
                with urllib.request.urlopen(urllib.request.Request(urls[k % len(urls)], data=data, headers=AGENT), timeout=240) as r:
                    body = r.read()
                if b'"remark": "runtime error' in body[-600:]: raise OSError('cut short')
                break
            except Exception as e:
                print('  retry', name, k, e, flush=True)
                time.sleep(7)
        else:
            raise SystemExit('gave up on ' + name)
        with open(path, 'wb') as o: o.write(body)
    return open(path, 'rb').read()

def centre(name):
    if name in ORIGIN: return ORIGIN[name]
    for f in json.loads(get(SRC, 'f1.geojson'))['features']:
        if f['properties']['id'] == FEATURE[name]:
            c = np.array(f['geometry']['coordinates'])[:, :2]
            return c[:, 1].mean(), c[:, 0].mean()

def plan(name):
    """The nodes of `circuits.data.ts`: x east, y north, z up, metres."""
    text = open(os.path.join(ROOT, 'src/games/grandprix/circuits.data.ts')).read()
    m = re.search(name + r": \{ width: (\d+), nodes: '([^']+)'", text)
    return float(m[1]), np.array([[float(v) / 10 for v in p.split(',')] for p in m[2].split(' ')])

def scale(name):
    lat, _ = centre(name)
    return 111320 * math.cos(math.radians(lat)), 110540

def osm(name, reach=1100):
    lat, lon = centre(name); kx, ky = scale(name); _, p = plan(name)
    box = f'{lat + (p[:, 1].min() - reach) / ky:.5f},{lon + (p[:, 0].min() - reach) / kx:.5f},{lat + (p[:, 1].max() + reach) / ky:.5f},{lon + (p[:, 0].max() + reach) / kx:.5f}'
    q = f'''[out:json][timeout:200][bbox:{box}];(
wr[building];wr["building:part"];wr[leisure~"^(bleachers|stadium|pitch|park|golf_course|track|swimming_pool|marina|sports_centre)$"];
wr[landuse];wr[natural];nwr[man_made];nwr[attraction];nwr[tourism];wr[amenity=parking];wr[aeroway];wr[waterway];wr[highway];wr[railway~"^(rail|tram)$"];node[natural=tree];
);out geom;'''
    return json.loads(get(OVERPASS, f'osm-{name}.json', urllib.parse.urlencode({'data': q}).encode()))['elements']

if __name__ == '__main__':
    import sys
    for n in sys.argv[1:] or IDS:
        t = time.time(); e = osm(n); print(n, len(e), f'{time.time() - t:.0f}s', flush=True)
