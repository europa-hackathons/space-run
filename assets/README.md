# Assets

Source material for the game's 3D models. The game itself loads the exported files in `public/models`.

## Concept art (`concepts/`)

Generated with ChatGPT in one thread, so the style stays consistent. Each image was the reference for the models built from it.

| File | Shows | Used for |
|---|---|---|
| `01-ship-first-concept.png` | The first, red and white player ship | Superseded by the dark version |
| `02-ship-nova.png` | The dark player fighter | Nova's ship (`ship.glb`) |
| `03-asteroids.png` | Six asteroids | `asteroid-1.glb` to `asteroid-6.glb` |
| `04-alien-ships.png` | Six alien ships | The six `alien-*.glb` models |
| `05-pilots-first-concept.png` | A human, a robot and an alien pilot | Superseded: all pilots became robots |
| `06-ships-bolt-zuri.png` | Bolt's and Zuri's ships | `ship-bolt.glb`, `ship-zuri.glb` |
| `07-robot-pilots.png` | The three robot pilots | `pilot-bolt.glb`, `pilot-nova.glb`, `pilot-zuri.glb` |
| `08-parts-first-concept.png` | The four shop parts in neutral colours | Superseded by the colourways |
| `09-parts-colourways.png` | The four parts in each ship's colours | The four `part-*.glb` models |

## Blender (`blender/`)

- `models.blend` holds every model in one scene.
- The `build_*.py` scripts generate the models from code, using the helpers in `meshkit.py`. Run one from Blender's Scripting tab to rebuild its models; they replace objects of the same name.
- Models face along -Y with +Z up. Exporting to glTF turns that into nose along +Z, which the game accounts for.

| Script | Builds |
|---|---|
| `build_ship.py` | Nova's ship |
| `build_ship_bolt.py`, `build_ship_zuri.py` | Bolt's and Zuri's ships |
| `build_pilots.py` | The three robot pilots, and their portrait images |
| `build_parts.py` | The four shop parts |
| `build_aliens.py`, `build_aliens_b.py`, `build_aliens_c.py` | The six alien ships |
| `build_asteroids.py`, `build_asteroids_b.py` | The six asteroids |
