"""What each of the eight teams has of its own: the numbers `dress` in car.py builds from. No figure of a real car is among them,
and no team has the features of one: they are dealt out so that any two cars differ in outline from ahead, behind and beside.

x is ahead, z up, metres. What the crew take hold of is the same on all of them (see the comments in `front_wing` and `rear_wing`).
snout: rows of the nose ahead of the front axle: x, height, half width, up, down, squareness.   legs: how the wing hangs from it.
top: how high the engine's cover is at COVER_X.   box: the way the air goes in.   pod: front edge, outer edge, top, squareness, cut under, mouth.
fw: the front wing's plan, its flaps (leading edge, height, chord, tilt, from where), its end plate.   rw: main plane and flaps (x, z, chord, tilt).
"""
COVER_X = (-0.42, -0.52, -0.75, -1.05, -1.40, -1.70, -1.80)
# Behind the airbox every cover comes down to within a hand of this at x -1.2, because that is where the hands of the crew are.
MID = dict(flaps=((2.06, 0.155, 0.17, 22, 0.13), (1.935, 0.226, 0.11, 38, 0.17)))
PLATES = {  # the end plates of the front wing, by the crew's corner (2.36, 0.17) and their hold on the top (2.17, 0.23)
    'step': [(2.40, 0.055), (1.80, 0.045), (1.80, 0.345), (1.96, 0.335), (2.26, 0.235), (2.40, 0.15)],
    'low': [(2.40, 0.055), (1.82, 0.045), (1.80, 0.235), (2.05, 0.262), (2.26, 0.240), (2.40, 0.16)],
    'rake': [(2.40, 0.055), (1.81, 0.045), (1.88, 0.400), (2.02, 0.395), (2.20, 0.250), (2.40, 0.15)],
    'tall': [(2.42, 0.055), (1.80, 0.045), (1.80, 0.300), (1.90, 0.330), (2.34, 0.300), (2.42, 0.20)],
    'horn': [(2.40, 0.055), (1.80, 0.045), (1.80, 0.420), (1.87, 0.420), (1.97, 0.260), (2.26, 0.235), (2.40, 0.15)],
}
ENDS = {  # those of the rear one. The crew have them by (-1.97, 0.31), (-2.30, 0.31) and (-2.40, 0.74), and slap them on top at x -2.10
    'full': [(-1.80, 0.300), (-1.80, 0.930), (-1.875, 1.000), (-2.420, 1.000), (-2.420, 0.300)],
    'step': [(-1.955, 0.300), (-1.955, 0.600), (-1.780, 0.660), (-1.780, 0.955), (-2.420, 0.955), (-2.420, 0.300)],
    'swept': [(-1.860, 0.300), (-1.920, 0.700), (-2.030, 1.030), (-2.460, 1.030), (-2.420, 0.640), (-2.320, 0.300)],
    'notch': [(-1.790, 0.300), (-1.850, 1.030), (-2.420, 1.030), (-2.420, 0.680), (-2.310, 0.590), (-2.310, 0.300)],
    'saw': [(-1.900, 0.300), (-1.780, 0.440), (-1.780, 0.720), (-1.960, 1.020), (-2.280, 1.020), (-2.420, 0.880), (-2.420, 0.460), (-2.320, 0.300)],
    'low': [(-1.760, 0.300), (-1.760, 0.880), (-1.800, 0.910), (-2.420, 0.910), (-2.420, 0.300)],
    'fan': [(-1.950, 0.300), (-1.830, 0.640), (-1.740, 0.900), (-2.460, 0.900), (-2.420, 0.640), (-2.310, 0.300)],
    'stair': [(-1.780, 0.300), (-1.780, 0.780), (-1.990, 0.800), (-1.990, 0.980), (-2.420, 0.980), (-2.420, 0.520), (-2.320, 0.480), (-2.320, 0.300)],
}
SHAPES = {
    'albion': dict(
        engine=12, arm='arm',
        snout=[(1.80, 0.362, 0.138, 0.084, 0.082, 2.8), (2.06, 0.392, 0.106, 0.060, 0.058, 2.6), (2.25, 0.408, 0.076, 0.040, 0.040, 2.4), (2.31, 0.411, 0.034, 0.020, 0.020, 2.0)], legs='two',
        top=(0.90, 0.955, 0.950, 0.895, 0.775, 0.61, 0.565), box='tall', pod=dict(front=0.60, out=0.695, top=0.425, p=4.6, under=0.0, mouth='wide'), gills='five', barge='vane', mirror='round', lamp='bars',
        fw=dict(plan='flat', plate='step', **MID), rw=dict(main=(-1.86, 0.735, 0.30, 8), flaps=[(-2.120, 0.795, 0.215, 42)], end='step', post='two', beam='straight'), fences=(0.154, 0.262, 0.370, 0.480)),
    'didcot': dict(
        engine=10, arm='metal',
        snout=[(1.80, 0.322, 0.128, 0.088, 0.086, 3.2), (2.08, 0.312, 0.094, 0.056, 0.050, 3.6), (2.30, 0.312, 0.070, 0.032, 0.026, 3.6), (2.335, 0.310, 0.052, 0.018, 0.016, 3.0)], legs='one',
        top=(0.90, 0.955, 0.960, 0.912, 0.862, 0.79, 0.73), box='round', pod=dict(front=0.42, out=0.70, top=0.520, p=7.0, under=0.0, mouth='tall'), gills='flank', barge='tall', mirror='wedge', lamp='bulbs',
        fw=dict(plan='gull', plate='rake', **MID), rw=dict(main=(-1.97, 0.860, 0.27, 7), flaps=[(-2.215, 0.905, 0.190, 34)], end='swept', post='one', beam='gull'), fences=(0.154, 0.318, 0.480)),
    'rossa': dict(
        engine=12, arm='arm',
        snout=[(1.80, 0.272, 0.118, 0.090, 0.090, 2.4), (2.12, 0.222, 0.078, 0.054, 0.052, 2.2), (2.33, 0.186, 0.040, 0.028, 0.026, 2.0), (2.385, 0.176, 0.016, 0.012, 0.012, 2.0)], legs='two',
        top=(0.86, 0.880, 0.870, 0.850, 0.800, 0.69, 0.62), box='oval', pod=dict(front=0.14, out=0.69, top=0.470, p=3.4, under=0.085, mouth='slot'), gills='three', barge='long', mirror='blade', lamp='round',
        fw=dict(plan='flat', plate='low', flaps=((2.05, 0.155, 0.23, 20, 0.12),)), rw=dict(main=(-1.86, 0.720, 0.34, 9), flaps=[(-2.165, 0.785, 0.240, 52)], end='full', post='two', beam='split'), fences=(0.154, 0.480)),
    'verdant': dict(
        engine=8, arm='metal',
        snout=[(1.80, 0.284, 0.134, 0.084, 0.090, 2.9), (2.10, 0.230, 0.120, 0.046, 0.048, 3.2), (2.27, 0.196, 0.114, 0.027, 0.028, 3.6), (2.35, 0.183, 0.088, 0.013, 0.015, 2.8)], legs='two',
        top=(0.86, 0.905, 0.890, 0.835, 0.670, 0.575, 0.555), box='fin', pod=dict(front=0.42, out=0.70, top=0.455, p=4.4, under=0.110, mouth='wide'), gills='none', barge='curl', mirror='round', lamp='posts',
        fw=dict(plan='flat', plate='horn', **MID), rw=dict(main=(-1.86, 0.752, 0.27, 8), flaps=[(-2.105, 0.806, 0.145, 34), (-2.225, 0.905, 0.125, 52)], end='notch', post='two', beam='straight'), fences=(0.154, 0.235, 0.316, 0.398, 0.480)),
    'tyrone': dict(
        engine=10, arm='arm',
        snout=[(1.80, 0.300, 0.142, 0.092, 0.095, 3.0), (2.08, 0.258, 0.122, 0.070, 0.066, 3.2), (2.24, 0.240, 0.108, 0.052, 0.052, 3.0), (2.31, 0.232, 0.062, 0.028, 0.030, 2.4)], legs='two',
        top=(0.72, 0.765, 0.805, 0.835, 0.765, 0.61, 0.555), box='ears', pod=dict(front=0.32, out=0.665, top=0.475, p=2.7, under=0.0, mouth='round'), gills='step', barge='tall', mirror='blade', lamp='posts',
        fw=dict(plan='flat', plate='tall', **MID), rw=dict(main=(-1.90, 0.830, 0.30, 9), flaps=[(-2.170, 0.890, 0.190, 36)], end='saw', post='two', beam='gull'), fences=(0.154, 0.318, 0.480)),
    'azur': dict(
        engine=10, arm='metal',
        snout=[(1.80, 0.340, 0.132, 0.082, 0.082, 2.6), (2.08, 0.330, 0.100, 0.054, 0.054, 2.4), (2.27, 0.318, 0.066, 0.034, 0.036, 2.2), (2.32, 0.314, 0.030, 0.016, 0.016, 2.0)], legs='keel',
        top=(0.82, 0.850, 0.855, 0.845, 0.760, 0.62, 0.575), box='letter', pod=dict(front=0.54, out=0.70, top=0.470, p=3.6, under=0.050, mouth='tri'), gills='three', barge='vane', mirror='wedge', lamp='round',
        fw=dict(plan='droop', plate='low', **MID), rw=dict(main=(-1.83, 0.670, 0.34, 7), flaps=[(-2.135, 0.720, 0.210, 44)], end='fan', post='one', beam='straight'), fences=(0.154, 0.262, 0.370, 0.480)),
    'emerald': dict(
        engine=8, arm='metal',
        snout=[(1.80, 0.334, 0.126, 0.080, 0.078, 2.2), (2.10, 0.342, 0.080, 0.048, 0.046, 2.0), (2.31, 0.346, 0.038, 0.024, 0.024, 2.0), (2.36, 0.346, 0.014, 0.010, 0.010, 2.0)], legs='one',
        top=(0.86, 0.905, 0.910, 0.870, 0.745, 0.59, 0.555), box='peak', pod=dict(front=0.27, out=0.70, top=0.500, p=4.4, under=0.060, mouth='tall'), gills='five', barge='long', mirror='round', lamp='bars',
        fw=dict(plan='gull', plate='step', flaps=((2.05, 0.155, 0.23, 24, 0.20),)), rw=dict(main=(-1.86, 0.690, 0.30, 9), flaps=[(-2.120, 0.745, 0.150, 30), (-2.240, 0.840, 0.130, 50)], end='stair', post='one', beam='split'), fences=(0.154, 0.480)),
    'faenza': dict(
        engine=8, arm='arm',
        snout=[(1.80, 0.292, 0.140, 0.100, 0.098, 2.6), (2.04, 0.258, 0.122, 0.092, 0.080, 2.5), (2.17, 0.246, 0.100, 0.074, 0.066, 2.3), (2.235, 0.242, 0.052, 0.040, 0.036, 2.0)], legs='two',
        top=(0.80, 0.830, 0.825, 0.810, 0.700, 0.58, 0.555), box='square', pod=dict(front=0.38, out=0.68, top=0.440, p=8.0, under=0.0, mouth='twin'), gills='flank', barge='curl', mirror='wedge', lamp='bulbs',
        fw=dict(plan='flat', plate='rake', flaps=((2.05, 0.155, 0.23, 20, 0.14),)), rw=dict(main=(-1.83, 0.735, 0.34, 6), flaps=[(-2.150, 0.775, 0.165, 40)], end='low', post='two', beam='straight'), fences=(0.154, 0.316, 0.480)),
}
