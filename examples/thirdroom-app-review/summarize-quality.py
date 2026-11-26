#!/usr/bin/env python3
"""Validate matched idle quality ablations, recomputing timing summaries from raw rows."""
import json, math, sys
from pathlib import Path
from urllib.parse import parse_qs
from summarize import require, summarize

samples = []
agents = set()
positions = []
for filename in sys.argv[1:]:
    data = json.loads(Path(filename).read_text())
    agents.add(data['userAgent'])
    params = parse_qs(data['reviewSearch'].lstrip('?'))
    require(params.get('appReview') == ['1'], 'Review not enabled')
    expected = {name: params.get(param) != ['0'] for name, param in
                [('shadows', 'reviewShadows'), ('msaa', 'reviewMSAA'), ('postprocessing', 'reviewPost')]}
    require(data['reviewQuality'] == expected, 'Quality metadata mismatch')
    validated = summarize(filename)
    for result, sample in zip(data['results'], validated):
        require(result['dimensions'] == {'width': 2000, 'height': 878} and result['quality'] == 2, 'Unmatched canvas/quality')
        require(result['tag'] == 'idle' and sample['horizontalDistance'] < 1e-8, 'Player moved')
        positions.append(result['game']['rawRows'][0][5:8])
        for actor in ['render', 'game']:
            rows = result[actor]['rawRows']
            intervals = [b[0]-a[0] for a,b in zip(rows, rows[1:])]
            summary = result[actor]['execution']
            ordered = sorted(intervals)
            require(summary['samplesMs'] == intervals, 'Interval history mismatch')
            require(summary['p99'] == ordered[min(len(ordered)-1, math.floor(len(ordered)*.99))], 'p99 mismatch')
            require(summary['max'] == max(intervals), 'Max mismatch')
            require(abs(summary['callbackHz'] - len(intervals)*1000/sum(intervals)) < 1e-9, 'Rate mismatch')
            require(summary['overTwoBudgets'] == sum(x > 1000/30 for x in intervals), 'Miss count mismatch')
        sample['reviewQuality'] = expected
        samples.append(sample)
require(len(agents) == 1, 'Browser changed between cases')
require(all(math.dist(p, positions[0]) < .01 for p in positions), 'Spawn position changed')
print(json.dumps({'measurement': 'matched idle worker callbacks; presentation unmeasured',
                  'userAgent': next(iter(agents)), 'playerPosition': positions[0], 'samples': samples}, indent=2))
