from pathlib import Path
import collections,json,statistics
r=Path('docs/research/storage-study-2026-11-23')
data=Path('.studio-dev/storage-data')
trials=json.loads((r/'trials.json').read_text())['trials']
extra=json.loads((r/'grouped-trials.json').read_text())
assert extra['status']=='complete'
trials+=extra['trials']
assert len(trials)==120
art=json.loads((data/'artifacts.json').read_text())
formats=art['formats']
formats['sqlite-blocks-zstd']=json.loads((data/'blocks-artifact.json').read_text())
summary={}
overlap=[]
for kind in formats:
    cases={}
    for case in ['full','beam','floor','drawing']:
        sample=[x for x in trials if x['format']==kind and x['case']==case]
        assert len(sample)==3
        cases[case]={
            'medianMs':statistics.median(x['operationMs'] for x in sample),
            'minMs':min(x['operationMs'] for x in sample),
            'maxMs':max(x['operationMs'] for x in sample),
            'medianProcessWallMs':statistics.median(x['processWallMs'] for x in sample),
            'medianPeakCommitBytes':statistics.median(x['memoryLoaded']['peakCommitBytes'] for x in sample),
            'medianPeakWorkingSetBytes':statistics.median(x['memoryLoaded']['peakWorkingSetBytes'] for x in sample),
            'nodeCount':sample[0]['proof']['nodes'],
        }
    summary[kind]={'bytes':formats[kind]['bytes'],'cases':cases}
for trial in trials:
    owners=trial['runner'].get('owners',[])
    peers=[o for o in owners if 'IFCX storage benchmark' not in o['label']]
    if peers:overlap.append({'format':trial['format'],'case':trial['case'],'owners':peers})
assert not overlap
cpu=[]
for t in trials:
    a=t['hostBefore']['cpuTicks'];b=t['hostAfter']['cpuTicks']
    total=(b[1]-a[1])+(b[2]-a[2])
    if total:
        cpu.append(100*(total-(b[0]-a[0]))/total)
result={
    'date':'2026-11-23','sourceCommit':'a11bd7067af0f1655ee1b20202e4143819d1c91e',
    'trialCount':len(trials),'repetitions':3,'formats':summary,
    'otherRunnerOwnersObserved':overlap,
    'minimumAvailablePhysicalBytes':min(t['hostBefore']['availablePhysicalBytes'] for t in trials),
    'systemBusyPercentMedian':statistics.median(cpu),
    'systemBusyPercentMax':max(cpu),
    'quietWindow':'2026-11-23T12:09:00Z/2026-11-23T12:12:54Z',
    'method':'Fresh Python processes, warm OS cache, random case order, shared 11/16 CPU pool. Storage decoding/materialization only, not rendering or semantic graph composition.',
}
(r/'summary.json').write_text(json.dumps(result,indent=2),encoding='utf8')
for name in ['expected.json','artifacts.json','blocks-artifact.json']:
    (r/name).write_bytes((data/name).read_bytes())
print('FORMAT | MB | FULL ms/MB | BEAM ms/MB | FLOOR ms/MB | DRAWING ms/MB')
for k,v in summary.items():
    cells=[]
    for case in ['full','beam','floor','drawing']:
        c=v['cases'][case]
        cells.append(f"{c['medianMs']:.1f}/{c['medianPeakCommitBytes']/1e6:.1f}")
    print(k,round(v['bytes']/1e6,2),' | '.join(cells))
print('TRIALS',len(trials),'OTHER_OWNERS',len(overlap),'SYSTEM_CPU',statistics.median(cpu),max(cpu))
