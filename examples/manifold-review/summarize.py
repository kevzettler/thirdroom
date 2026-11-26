#!/usr/bin/env python3
"""Validate committed review rows and report renderer independence, not presentation."""
import json
import math
import sys
from pathlib import Path

def check(condition, message):
    if not condition: raise ValueError(message)

def summarize(filename):
    data=json.loads(Path(filename).read_text())
    check(data['engine']=='actual-extracted-manifold' and data['useOffscreenCanvas'], 'Wrong engine/ownership')
    check(len(data['workers'])==2 and all('/src/manifold/core/' in u for u in data['workers']), 'Wrong worker entry points')
    check(not data['errors'], 'Run contains errors')
    output=[]
    for result in data['results']:
        check(14.5<=result['seconds']<=15.5, 'Invalid duration')
        render=result['render']['rawRows']; game=result['simulation']['rawRows']
        for rows in [render,game]:
            check(len(rows)>1,'Missing history')
            check(all(len(row)==5 and all(math.isfinite(x) for x in row) for row in rows),'Invalid row')
            check(all(rows[i][0]<=rows[i+1][0] for i in range(len(rows)-1)),'Unordered history')
            check(all(result['fromEpochMs']<=row[0]<=result['toEpochMs'] for row in rows),'Out-of-window row')
        check(all(row[2]>0 for row in render),'Inactive scene callback')
        check(len(render)==result['render']['frames'] and len(game)==result['simulation']['ticks'],'Incomplete counts')
        check(result['render']['execution']['count']==len(render)-1,'Incomplete intervals')
        row=dict(file=Path(filename).name,dimensions=data['dimensions'],quality=data['quality'],scenario=result['scenario'],
                 seconds=result['seconds'],renderCallbacks=len(render),callbackHz=result['render']['execution']['callbackHz'],
                 intervalP99Ms=result['render']['execution']['p99'],intervalMaxMs=result['render']['execution']['max'],
                 over33_333=result['render']['execution']['overTwoBudgets'],cpuP99Ms=result['render']['cpu']['p99'],
                 simulationTicks=len(game),drawCallsRange=[min(x[2] for x in render),max(x[2] for x in render)])
        if 'stall' in result:
            stall=result['stall'];start=stall['fromEpochMs'];end=stall['toEpochMs']
            during=[r for r in render if start<=r[0]<=end]
            check(result['fromEpochMs']<=start<end<=result['toEpochMs'],'Stall outside sample')
            check(1999<=end-start<=2100,'Invalid stall duration')
            check(not any(start<=r[0]<end for r in game),'Simulation advanced during stall')
            check(during==stall['rawRows'] and len(during)==stall['renderFrames'],'Incomplete stall history')
            check(len(set(r[3] for r in during))==1,'Simulation tick changed during stall')
            check(all(r[4]==1 for r in during),'Unexpected fresh snapshot during stall')
            row.update(stallMs=end-start,renderCallbacksDuringStall=len(during),simulationTickDuringStall=during[0][3],
                       staleRenderCallbacksDuringStall=sum(r[4] for r in during))
        output.append(row)
    return output

if __name__=='__main__':
    check(len(sys.argv)>1,'Usage: summarize.py EXPORT.json [...]')
    print(json.dumps({'measurement':'actor callback timing; presentation unmeasured','samples':[r for f in sys.argv[1:] for r in summarize(f)]},indent=2))
