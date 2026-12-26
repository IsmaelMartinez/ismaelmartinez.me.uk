"""Counts which trees have been recorded round each circuit, from GBIF's open occurrence records.

Not in CI. The planting in `circuits.ts` was written from what this prints. The
counts say what is there, not how much of it: people record the curious before
the common, so they were read together with what each place is known to be
planted with.

    python3 scripts/grandprix/flora.py
"""
import json, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import places

GENERA = """Quercus Fagus Betula Fraxinus Acer Populus Salix Tilia Carpinus Robinia Alnus Ulmus Prunus Platanus Castanea Aesculus Juglans Corylus Pinus Picea
Abies Pseudotsuga Larix Cupressus Cedrus Cryptomeria Chamaecyparis Juniperus Taxus Thuja Tsuga Metasequoia Araucaria Olea Phoenix Washingtonia
Chamaerops Trachycarpus Livistona Syagrus Euterpe Roystonea Archontophoenix Ceratonia Pittosporum Eucalyptus Corymbia Acacia Vachellia Senegalia
Searsia Celtis Combretum Jacaranda Schinus Casuarina Callitris Allocasuarina Ficus Melia Tipuana Handroanthus Tabebuia Cecropia Schizolobium Ceiba
Libidibia Tibouchina Pleroma Taxodium Buddleja Erythrina Ligustrum Castanopsis Zelkova Camellia Cinnamomum Machilus Ilex Phyllostachys Pleioblastus
Ailanthus Laurus Arbutus Melaleuca Callistemon Magnolia Lagunaria Agonis Morus Liquidambar""".split()
API = 'https://api.gbif.org/v1/'

def ask(path):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + path, headers=places.AGENT), timeout=60) as r: return json.load(r)
        except OSError:
            if k == 3: raise
            time.sleep(3)

def around(name, keys, d=0.11):
    lat, lon = places.centre(name)
    r = ask(f'occurrence/search?limit=0&kingdomKey=6&facet=genusKey&facetLimit=3000&decimalLatitude={lat - d:.2f},{lat + d:.2f}&decimalLongitude={lon - d * 1.3:.2f},{lon + d * 1.3:.2f}')
    return name, [(keys[int(c['name'])], c['count']) for c in r['facets'][0]['counts'] if int(c['name']) in keys][:22]

if __name__ == '__main__':
    with ThreadPoolExecutor(5) as pool:
        keys = dict(zip(pool.map(lambda g: ask(f'species/match?rank=GENUS&kingdom=Plantae&name={g}').get('usageKey'), GENERA), GENERA))
        for name, rows in pool.map(lambda c: around(c, keys), places.IDS): print(name, ' '.join(f'{g}:{n}' for g, n in rows), flush=True)
