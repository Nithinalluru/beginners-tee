import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import grip_solver
grip_solver.main(os.path.join(HERE, 'cache'))
