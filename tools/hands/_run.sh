#!/bin/bash
# usage: _run.sh grip1,grip2   -> solve + previews into qa wip
cd /workspace/beginners-tee/tools/hands
B=/workspace/blender-dist/current/blender
GRIPS=$1 $B -b --factory-startup --python-expr "import sys,os;sys.path.insert(0,os.getcwd());import grasp;grasp.main('cache','$1'.split(','))" 2>&1 | grep -v "^Blender\|^$\|Read prefs\|Blender quit"
for g in $(echo $1 | tr ',' ' '); do $B -b --factory-startup -P _preview2.py -- $g /workspace/beginners-tee-qa/v3/m2-hands/wip/$g $2 > /dev/null 2>&1; done
echo done
