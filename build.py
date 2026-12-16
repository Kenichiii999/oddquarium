#!/usr/bin/env python3
"""Build single-file index.html: inline Phaser + base64 sprites into game.js."""
import base64, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
sprites = {}
for fn in sorted(os.listdir(os.path.join(HERE, 'sprites'))):
    if fn.endswith('.png') and fn != 'pelangi.png':
        key = fn[:-4]
        with open(os.path.join(HERE, 'sprites', fn), 'rb') as f:
            sprites[key] = 'data:image/png;base64,' + base64.b64encode(f.read()).decode()
game = open(os.path.join(HERE, 'game.js')).read()
game = game.replace('/*__SPRITES__*/{}', json.dumps(sprites))
phaser = open(os.path.expanduser('~/workspace/skill-check/phaser/node_modules/phaser/dist/phaser.min.js')).read()
html = f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>Oddquarium — Prototipe</title>
<style>
  html,body{{margin:0;padding:0;background:#06283d;height:100%;overflow:hidden}}
  #game{{width:100%;height:100%}}
  canvas{{touch-action:none}}
</style>
</head>
<body>
<div id="game"></div>
<script>
{phaser}
</script>
<script>
{game}
</script>
</body>
</html>
"""
out = os.path.join(HERE, 'index.html')
open(out, 'w').write(html)
print('built', out, os.path.getsize(out), 'bytes, sprites:', ', '.join(sprites))
