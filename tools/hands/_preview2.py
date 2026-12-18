"""Posed preview renders: blender -b -P _preview2.py -- grip outprefix [strength]"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
src = open(os.path.join(HERE, '_preview.py')).read()
src = src.replace("json.load(open(os.path.join(HERE, 'cache', 'params.json')))", "json.load(open(os.path.join(HERE, 'cache', 'poses.json')))")
exec(compile(src, '_preview.py', 'exec'))
