#!/usr/bin/env python3
"""Validate normal-app rendering and actual player/animation activity from immutable rows."""
import json,math,sys
from pathlib import Path

def require(value,message):
    if not value: raise ValueError(message)

def summarize(filename):
    data=json.loads(Path(filename).read_text())
    require(data['entry'].startswith('thirdroom/index.html -> src/main.tsx'),'Wrong entry')
    require(data['useOffscreenCanvas'] and all(data['observedWorkers'].values()),'Missing real workers')
    output=[]
    for result in data['results']:
        render=result['render']['rawRows'];game=result['game']['rawRows']
        require(14.5<=result['seconds']<=15.5,'Invalid duration')
        for rows in [render,game]:
            require(len(rows)>1 and all(len(row)==16 and all(math.isfinite(x) for x in row) for row in rows),'Invalid history')
            require(all(rows[i][0]<=rows[i+1][0] for i in range(len(rows)-1)),'Unordered history')
            require(all(result['fromEpochMs']<=r[0]<=result['toEpochMs'] for r in rows),'Rows outside sample')
        require(all(r[2]>0 for r in render) and len(render)==result['render']['frames'],'Inactive render callbacks')
        require(len(game)==result['game']['ticks'] and all(r[15]==1 for r in game),'Missing player history')
        require(result['render']['execution']['count']==len(render)-1,'Incomplete intervals')
        distance=sum(math.hypot(b[5]-a[5],b[7]-a[7]) for a,b in zip(game,game[1:]))
        require(abs(distance-result['player']['horizontalDistance'])<1e-6,'Travel summary mismatch')
        mixer=game[-1][8]-game[0][8]
        require(mixer>10,'Animation mixer did not advance')
        ranges=[max(r[c] for r in game)-min(r[c] for r in game) for c in [11,12,13,14]]
        require(all(abs(a-b)<1e-9 for a,b in zip(ranges,result['player']['boneQuaternionRanges'])),'Joint range mismatch')
        locomotion=sum(data['clipCodes'][int(r[9])].startswith(('Walk','Run','Strafe')) and r[10]>.1 for r in game)
        if result['tag']=='movement': require(distance>.5 and locomotion>20 and max(ranges)>.05,'Unproven movement/animation')
        output.append(dict(file=Path(filename).name,tag=result['tag'],dimensions=result['dimensions'],quality=result['quality'],seconds=result['seconds'],renderCallbacks=len(render),callbackHz=result['render']['execution']['callbackHz'],intervalP99Ms=result['render']['execution']['p99'],intervalMaxMs=result['render']['execution']['max'],over33_333=result['render']['execution']['overTwoBudgets'],callbackCpuP99Ms=result['render']['cpu']['p99'],gameTicks=len(game),horizontalDistance=distance,clips=result['player']['clips'],locomotionTicks=locomotion,mixerAdvance=mixer,leftLegQuaternionRanges=ranges,drawCallsRange=[min(r[2] for r in render),max(r[2] for r in render)]))
    return output
if __name__=='__main__':
    require(len(sys.argv)>1,'Usage: summarize.py EXPORT.json [...]')
    print(json.dumps({'measurement':'worker callback timings with normal player/animation; presentation unmeasured','samples':[r for name in sys.argv[1:] for r in summarize(name)]},indent=2))
