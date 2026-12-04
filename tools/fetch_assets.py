"""Download CC0 assets from Poly Haven (https://polyhaven.com, CC0 license)."""
import json, os, sys, urllib.request, concurrent.futures as cf
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
UA = {'User-Agent': 'aethera-builder'}
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
def save(url, path):
    path = os.path.normpath(path)
    if os.path.exists(path) and os.path.getsize(path) > 0: return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(get(url)); return path
def files(a): return json.loads(get(f'https://api.polyhaven.com/files/{a}'))
jobs = []
HDRIS = {'kloofendal_48d_partly_cloudy_puresky': '2k', 'qwantani_dusk_2_puresky': '2k'}
TEX = {'large_sandstone_blocks_01': '2k', 'marble_01': '2k', 'grassy_cobblestone': '2k', 'castle_wall_slates': '2k'}
MODELS = {'island_tree_01': '1k', 'pine_tree_01': '1k', 'shrub_01': '1k', 'rock_moss_set_01': '1k', 'boulder_01': '1k', 'fern_02': '1k', 'namaqualand_boulder_02': '1k'}
for a, r in HDRIS.items():
    jobs.append((files(a)['hdri'][r]['hdr']['url'], f'{ROOT}/hdri/{a}_{r}.hdr'))
for a, r in TEX.items():
    f = files(a)
    for m, key in [('diff', 'Diffuse'), ('nor_gl', 'nor_gl'), ('arm', 'arm')]:
        jobs.append((f[key][r]['jpg']['url'], f'{ROOT}/textures/{a}/{m}.jpg'))
for a, r in MODELS.items():
    g = files(a)['gltf'][r]['gltf']
    jobs.append((g['url'], f'{ROOT}/models/{a}/{a}.gltf'))
    for rel, inc in g['include'].items():
        jobs.append((inc['url'], f'{ROOT}/models/{a}/{rel}'))
with cf.ThreadPoolExecutor(8) as ex:
    for p in ex.map(lambda j: save(*j), jobs): print('ok', os.path.relpath(p, ROOT))
