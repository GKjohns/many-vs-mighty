"""Tables behind data/gen/findings.md. Run from the repo root:
    npx tsx bench/gen_summary.ts > gen.json && python3 bench/gen_analysis.py gen.json
Part 1 prints the per-lineage tables and sections A to F from the summary; part 2 prints paired accuracy
differences (bootstrap over shared tasks), throughput, and the no-answer breakdown from the raw rows."""
import json, math, sys, collections, datetime, statistics
P = ''
S = json.load(open(sys.argv[1]))
def jl(f):
    out = []
    for l in open(P + f):
        if l.strip():
            try: out.append(json.loads(l))
            except Exception: pass
    return out
core_runs = jl('data/runs.jsonl'); gen_runs = jl('data/gen/runs.jsonl')
core_calls = {c['key']: c for c in jl('data/calls.jsonl')}; gen_calls_all = jl('data/gen/calls.jsonl')
gen_calls = {}
for c in gen_calls_all:
    if c['ok'] or (c.get('error') or '').startswith('timeout-final'): gen_calls[c['key']] = c
half = lambda t: int(t.split('-')[-1]) <= 2
mean = lambda xs: sum(xs) / len(xs) if xs else float('nan')
def months(a, b):
    da = datetime.date.fromisoformat(a); db = datetime.date.fromisoformat(b)
    return (db - da).days / 30.44
pct = lambda x: '-' if x is None else f'{100*x:.0f}%'
def money(x):
    return '-' if x is None else (f'{x:.4f}' if x < 0.1 else f'{x:.3f}')
def tok(x): return '-' if x is None else f'{x:,.0f}'

print('## TABLES')
for L in S['lineages']:
    anyhalf = any(m['half'] for m in L['models'])
    for key, title in ([('armsHalf', 'shared 30 tasks'), ('arms', 'all tasks each model ran')] if anyhalf else [('arms', 'all 60 tasks')]):
        print(f"\n### {L['name']} ({title})\n")
        print('| Model | Released | List $ in/out | Arm | Runs (tasks) | Accuracy [95%] | Out tokens | Reasoning share | Sec mean / median | $ per task | $ per correct |')
        print('|---|---|---|---|---|---|---|---|---|---|---|')
        for m in L['models']:
            for a, s in m[key].items():
                if key == 'arms' and anyhalf and False: pass
                share = '-' if not s['outTok'] else f"{100*(s['reasonTok'] or 0)/s['outTok']:.0f}%"
                print(f"| {m['name']}{' (current)' if m['current'] else ''}{' (half set)' if m['half'] and key=='arms' else ''} | {m['released']} | {m['inPerM']}/{m['outPerM']} | {a} | {s['n']} ({s['nTasks']}) | {pct(s['acc'])} [{pct(s['lo'])}, {pct(s['hi'])}] | {tok(s['outTok'])} | {share} | {s['sec']:.0f} / {s['secMedian']:.0f} | {money(s['cost'])} | {money(s['perCorrect'])} |")

# ---------- a. pairwise
print('\n## A. PAIRWISE (primary arm: low, or default where the model has no reasoning setting)')
def prim(m, key):
    a = m[key]
    return a.get('low') or a.get('default')
def verdict(old, new, lower_better=True, thr=0.10):
    if old is None or new is None or old == 0: return 'n/a'
    ch = new / old - 1
    if abs(ch) < thr: return 'flat'
    return 'better' if (ch < 0) == lower_better else 'worse'
tot = collections.Counter(); rowsA = []
for L in S['lineages']:
    key = 'armsHalf' if any(m['half'] for m in L['models']) else 'arms'
    ms = [m for m in L['models'] if prim(m, key)]
    for o, n in zip(ms, ms[1:]):
        so, sn = prim(o, key), prim(n, key)
        dacc = sn['acc'] - so['acc']
        va = 'flat' if abs(dacc) < 0.05 else ('better' if dacc > 0 else 'worse')
        vt = verdict(so['outTok'], sn['outTok']); vs = verdict(so['secMedian'], sn['secMedian']); vc = verdict(so['cost'], sn['cost'])
        vs_ = [va, vt, vs, vc]
        cls = 'clean sweep' if all(v == 'better' for v in vs_) else ('no regression' if 'worse' not in vs_ else 'trade')
        tot[cls] += 1
        rowsA.append((L['id'], o['name'], n['name'], months(o['released'], n['released']), so, sn, vs_, cls))
print('| Lineage | Upgrade | Months | Accuracy | Out tokens | Seconds | $ per task | Verdict |')
print('|---|---|---|---|---|---|---|---|')
for lid, on, nn, mo, so, sn, v, cls in rowsA:
    print(f"| {lid} | {on} to {nn} | {mo:.1f} | {pct(so['acc'])} to {pct(sn['acc'])} ({v[0]}) | {tok(so['outTok'])} to {tok(sn['outTok'])} ({v[1]}) | {so['secMedian']:.0f} to {sn['secMedian']:.0f} ({v[2]}) | {money(so['cost'])} to {money(sn['cost'])} ({v[3]}) | {cls} |")
print(dict(tot), 'of', len(rowsA))

# high arm pairs
print('\nhigh-arm pairs (all 60 unless lineage half)')
for L in S['lineages']:
    key = 'armsHalf' if any(m['half'] for m in L['models']) else 'arms'
    ms = [m for m in L['models'] if m[key].get('high')]
    for o, n in zip(ms, ms[1:]):
        so, sn = o[key]['high'], n[key]['high']
        print(f"| {L['id']} | {o['name']} to {n['name']} high | {pct(so['acc'])} to {pct(sn['acc'])} | {tok(so['outTok'])} to {tok(sn['outTok'])} | {so['sec']:.0f} to {sn['sec']:.0f} | {money(so['cost'])} to {money(sn['cost'])} | n {so['nTasks']}/{sn['nTasks']}")

# ---------- b. shape over time
print('\n## B. SHAPE OVER TIME (primary arm, like-for-like set)')
for L in S['lineages']:
    key = 'armsHalf' if any(m['half'] for m in L['models']) else 'arms'
    ms = [m for m in L['models'] if prim(m, key)]
    t0 = ms[0]['released']
    print(f"\n{L['name']}")
    print('| Model | Months since oldest | Accuracy | Out tokens | Seconds | $ per task | $ vs current |')
    print('|---|---|---|---|---|---|---|')
    cur = prim(ms[-1], key)
    for m in ms:
        s = prim(m, key)
        print(f"| {m['name']} | {months(t0, m['released']):.1f} | {pct(s['acc'])} | {tok(s['outTok'])} | {s['sec']:.0f} | {money(s['cost'])} | {s['cost']/cur['cost']:.1f}x |")
    # reasoning-capable only for per-year multiples
    rs = [m for m in ms if m[key].get('low')]
    if len(rs) >= 2:
        o, n = rs[0], rs[-1]; yrs = months(o['released'], n['released']) / 12
        so, sn = o[key]['low'], n[key]['low']
        f = lambda a, b: (a / b) ** (1 / yrs)
        print(f"oldest reasoning model {o['name']} to {n['name']}: {yrs*12:.1f} months; total factor cost {so['cost']/sn['cost']:.1f}x, tokens {so['outTok']/sn['outTok']:.1f}x, seconds {so['sec']/sn['sec']:.1f}x; per year: cost {f(so['cost'], sn['cost']):.1f}x, tokens {f(so['outTok'], sn['outTok']):.1f}x, seconds {f(so['sec'], sn['sec']):.1f}x; accuracy {pct(so['acc'])} to {pct(sn['acc'])}")
        # biggest single step share (log)
        steps = [(a['name'], b['name'], math.log(a[key]['low']['cost'] / b[key]['low']['cost'])) for a, b in zip(rs, rs[1:])]
        totlog = math.log(so['cost'] / sn['cost'])
        print('  step shares of log cost change:', ', '.join(f"{a} to {b}: {math.exp(x):.2f}x ({100*x/totlog:.0f}%)" for a, b, x in steps))
        steps = [(a['name'], b['name'], math.log(a[key]['low']['outTok'] / b[key]['low']['outTok'])) for a, b in zip(rs, rs[1:])]
        print('  step factors tokens:', ', '.join(f"{a} to {b}: {math.exp(x):.2f}x" for a, b, x in steps))
        steps = [(a['name'], b['name'], math.log(a[key]['low']['sec'] / b[key]['low']['sec'])) for a, b in zip(rs, rs[1:])]
        print('  step factors seconds:', ', '.join(f"{a} to {b}: {math.exp(x):.2f}x" for a, b, x in steps))

# ---------- c. reasoning at low
print('\n## C. REASONING TOKENS AT LOW / ACC VS TOKENS (like-for-like set)')
for L in S['lineages']:
    key = 'armsHalf' if any(m['half'] for m in L['models']) else 'arms'
    print(f"\n{L['name']}")
    print('| Model | Arm | Reasoning tokens | Out tokens | Accuracy | $ per task | Correct per 1k out tokens | Correct per $ |')
    print('|---|---|---|---|---|---|---|---|')
    for m in L['models']:
        for a, s in m[key].items():
            print(f"| {m['name']} | {a} | {tok(s['reasonTok'])} | {tok(s['outTok'])} | {pct(s['acc'])} | {money(s['cost'])} | {1000*s['acc']/s['outTok']:.2f} | {s['acc']/s['cost']:.0f} |")

# ---------- d. price vs tokens
print('\n## D. PRICE VS TOKEN DECOMPOSITION (low arm, oldest reasoning-capable to current, like-for-like set)')
def tokmeans(model, harness, current, halfonly):
    rs = [r for r in (core_runs if current else gen_runs) if r['model'] == model and r['harness'] == harness and (not halfonly or half(r['taskId']))]
    return mean([r['inputTokens'] for r in rs]), mean([r['outputTokens'] for r in rs]), mean([r['costUsd'] for r in rs])
print('| Lineage | From | To | $ per task | Total factor | Price factor | Token factor | List-price check (old, new) |')
print('|---|---|---|---|---|---|---|---|')
for L in S['lineages']:
    anyhalf = any(m['half'] for m in L['models'])
    key = 'armsHalf' if anyhalf else 'arms'
    rs = [m for m in L['models'] if m[key].get('low')]
    for o in rs[:-1]:
        n = rs[-1]
        io, oo, co = tokmeans(o['id'], 'single-low', o['current'], anyhalf)
        inn, on_, cn = tokmeans(n['id'], 'single-low', n['current'], anyhalf)
        lo_old = (io * o['inPerM'] + oo * o['outPerM']) / 1e6
        lo_newprice = (io * n['inPerM'] + oo * n['outPerM']) / 1e6
        ln_new = (inn * n['inPerM'] + on_ * n['outPerM']) / 1e6
        price = lo_newprice / lo_old; tokf = ln_new / lo_newprice
        print(f"| {L['id']} | {o['name']} | {n['name']} | {money(co)} to {money(cn)} | {cn/co:.3f}x | {price:.3f}x | {tokf:.3f}x | recorded/list {co/lo_old:.2f}, {cn/ln_new:.2f} |")

# ---------- e. harness question
print('\n## E. HARNESS QUESTION')
def stats(runs):
    if not runs: return None
    bt = collections.defaultdict(list)
    for r in runs: bt[r['taskId']].append(1 if r['correct'] else 0)
    return dict(n=len(runs), nt=len(bt), acc=mean([1 if r['correct'] else 0 for r in runs]), cost=mean([r['costUsd'] for r in runs]), sec=mean([r['wallMs'] for r in runs]) / 1000, calls=mean([r['nCalls'] for r in runs]))
def show(label, s):
    print(f"| {label} | {s['n']} ({s['nt']}) | {pct(s['acc'])} | {money(s['cost'])} | {s['sec']:.0f} | {s['calls']:.1f} |")
for subset, name in ((lambda t: True, 'all 60'), (half, 'shared 30')):
    print(f"\n{name}")
    print('| Configuration | Runs (tasks) | Accuracy | $ per task | Seconds | Calls |')
    print('|---|---|---|---|---|---|')
    for model in ['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna', 'google/gemini-3.8-flash']:
        hs = sorted({r['harness'] for r in core_runs if r['model'] == model})
        for h in hs:
            s = stats([r for r in core_runs if r['model'] == model and r['harness'] == h and subset(r['taskId'])])
            if s: show(f"{model.split('/')[1]} {h} (current, core)", s)
    for model in sorted({r['model'] for r in gen_runs}):
        for h in sorted({r['harness'] for r in gen_runs if r['model'] == model}):
            s = stats([r for r in gen_runs if r['model'] == model and r['harness'] == h and subset(r['taskId'])])
            if s: show(f"{model.split('/')[1]} {h}", s)
    for model in ['anthropic/claude-sonnet-5.6', 'openai/gpt-6.2-sol']:
        for h in ['single-low', 'single-high']:
            s = stats([r for r in core_runs if r['model'] == model and r['harness'] == h and subset(r['taskId'])])
            if s: show(f"{model.split('/')[1]} {h} (current, core)", s)

# ---------- f. failure modes
print('\n## F. FAILURE MODES')
def classify(c):
    e = c.get('error') or ''
    if not c['ok']:
        return 'timeout' if e.startswith('timeout-final') else 'error'
    if e.startswith('empty-text'): return 'empty (output cap)' if 'length' in e else 'empty (' + e.split(':')[1] + ')'
    if c['answer'] is None:
        return 'cut off at output cap, no answer' if e == 'finish:length' else ('no ANSWER line (' + e + ')' if e else 'no ANSWER line')
    return 'answered'
print('| Model | Arm | Runs | Answered | No ANSWER line | Cut off at cap | Empty at cap | Timeout | Other | Accuracy as scored | Accuracy among answered |')
print('|---|---|---|---|---|---|---|---|---|---|---|')
fail_examples = collections.defaultdict(list)
def frow(model, harness, runs, calls, tag=''):
    cnt = collections.Counter(); right = 0
    for r in runs:
        c = calls.get(r['callKeys'][0])
        k = classify(c) if c else 'missing'
        cnt[k] += 1; right += 1 if r['correct'] else 0
        if k != 'answered' and c: fail_examples[(model, harness, k)].append(c)
    n = len(runs); ans = cnt['answered']
    other = n - ans - cnt['no ANSWER line'] - cnt['cut off at output cap, no answer'] - cnt['empty (output cap)'] - cnt['timeout']
    print(f"| {model.split('/')[1]}{tag} | {harness[7:]} | {n} | {ans} | {cnt['no ANSWER line']} | {cnt['cut off at output cap, no answer']} | {cnt['empty (output cap)']} | {cnt['timeout']} | {other} | {pct(right/n)} | {pct(right/ans) if ans else '-'} |")
    return cnt
allc = collections.Counter()
for L in S['lineages']:
    for m in L['models']:
        for a in m['arms']:
            h = 'single-' + a
            if m['current']:
                rs = [r for r in core_runs if r['model'] == m['id'] and r['harness'] == h]
                frow(m['id'], h, rs, core_calls, ' (current)')
            else:
                rs = [r for r in gen_runs if r['model'] == m['id'] and r['harness'] == h]
                allc.update(frow(m['id'], h, rs, gen_calls))
print('gen totals', dict(allc))
print('other error kinds:', collections.Counter((c['model'], (c.get('error') or '')[:50]) for c in gen_calls_all if not c['ok']).most_common(20))
print('gen ok-with-error kinds:', collections.Counter((c['model'].split('/')[1], c['harness'][7:], (c.get('error') or '')[:30]) for c in gen_calls.values() if c.get('error')).most_common(40))

# spend
print('\n## SPEND')
cal = sum(c.get('costUsd') or 0 for c in jl('data/gen/.calibration/calls.jsonl')); mainsp = sum(c.get('costUsd') or 0 for c in gen_calls_all)
print(f'calibration {cal:.3f} main {mainsp:.3f} total {cal+mainsp:.3f}; main calls {len(gen_calls_all)} runs {len(gen_runs)}')
by = collections.defaultdict(lambda: [0, 0.0])
for r in gen_runs:
    by[r['config']][0] += 1; by[r['config']][1] += r['costUsd']
for k, v in sorted(by.items()): print(f'  {k}: {v[0]} runs ${v[1]:.2f}')


# ====================== part 2: raw rows ======================
def part2():
    import random, re
    P = ''
    def jl(f): return [json.loads(l) for l in open(P + f) if l.strip()]
    gen = jl('data/gen/runs.jsonl'); core = [r for r in jl('data/runs.jsonl')]
    gcalls = jl('data/gen/calls.jsonl'); ccalls = jl('data/calls.jsonl')
    tasks = {t['id']: t for t in json.load(open(P + 'data/tasks.json'))}
    half = lambda t: int(t.split('-')[-1]) <= 2
    CUR = {'anthropic/claude-haiku-5.5', 'anthropic/claude-sonnet-5.6', 'openai/gpt-6-luna', 'openai/gpt-6.2-sol', 'google/gemini-3.8-flash'}
    def bytask(model, harness, halfonly):
        src = core if model in CUR else gen
        d = collections.defaultdict(list)
        for r in src:
            if r['model'] == model and r['harness'] == harness and (not halfonly or half(r['taskId'])): d[r['taskId']].append(1.0 if r['correct'] else 0.0)
        return {k: sum(v) / len(v) for k, v in d.items()}
    def diff(a, b, halfonly, B=4000):
        ma, mb = bytask(*a, halfonly), bytask(*b, halfonly)
        ids = sorted(set(ma) & set(mb))
        rnd = random.Random(7)
        ds = []
        for _ in range(B):
            s = [rnd.choice(ids) for _ in ids]
            ds.append(sum(mb[i] - ma[i] for i in s) / len(s))
        ds.sort()
        d = sum(mb[i] - ma[i] for i in ids) / len(ids)
        return len(ids), d, ds[int(B * .025)], ds[int(B * .975)]
    A, O, G = 'anthropic/claude-', 'openai/', 'google/gemini-'
    L = 'single-low'; H = 'single-high'; D = 'single-default'
    pairs = [
     ('haiku', (A+'haiku-4.5', L), (A+'haiku-5.5', L), True), ('haiku high', (A+'haiku-4.5', H), (A+'haiku-5.5', H), True),
     ('sonnet', (A+'sonnet-4.5', L), (A+'sonnet-4.6', L), True), ('sonnet', (A+'sonnet-4.6', L), (A+'sonnet-5', L), True), ('sonnet', (A+'sonnet-5', L), (A+'sonnet-5.5', L), True), ('sonnet', (A+'sonnet-5.5', L), (A+'sonnet-5.6', L), True),
     ('sonnet 60', (A+'sonnet-5.5', L), (A+'sonnet-5.6', L), False), ('sonnet high 60', (A+'sonnet-5.5', H), (A+'sonnet-5.6', H), False), ('sonnet oldest-newest', (A+'sonnet-4.5', L), (A+'sonnet-5.6', L), True),
     ('oai small', (O+'gpt-4o-mini', D), (O+'gpt-4.1-nano', D), False), ('oai small', (O+'gpt-4.1-nano', D), (O+'gpt-5-nano', L), False), ('oai small', (O+'gpt-5-nano', L), (O+'gpt-5.4-nano', L), False), ('oai small', (O+'gpt-5.4-nano', L), (O+'gpt-5.6-luna', L), False), ('oai small', (O+'gpt-5.6-luna', L), (O+'gpt-6-luna', L), False),
     ('oai small 5.4nano->luna6 low', (O+'gpt-5.4-nano', L), (O+'gpt-6-luna', L), False),
     ('oai small high', (O+'gpt-5-nano', H), (O+'gpt-5.4-nano', H), False), ('oai small high', (O+'gpt-5.4-nano', H), (O+'gpt-5.6-luna', H), False), ('oai small high', (O+'gpt-5.6-luna', H), (O+'gpt-6-luna', H), False),
     ('oai mid', (O+'gpt-4o', D), (O+'gpt-4.1', D), True), ('oai mid', (O+'gpt-4.1', D), (O+'gpt-5', L), True), ('oai mid', (O+'gpt-5', L), (O+'gpt-5.2', L), True), ('oai mid', (O+'gpt-5.2', L), (O+'gpt-5.4', L), True), ('oai mid', (O+'gpt-5.4', L), (O+'gpt-6-sol', L), True), ('oai mid', (O+'gpt-6-sol', L), (O+'gpt-6.2-sol', L), True),
     ('oai mid 60', (O+'gpt-6-sol', L), (O+'gpt-6.2-sol', L), False), ('oai mid high 60', (O+'gpt-6-sol', H), (O+'gpt-6.2-sol', H), False), ('oai mid oldest reasoning-newest', (O+'gpt-5', L), (O+'gpt-6.2-sol', L), True),
     ('flash', (G+'2.5-flash', L), (G+'3-flash', L), True), ('flash', (G+'3-flash', L), (G+'3.6-flash', L), False), ('flash', (G+'3.6-flash', L), (G+'3.7-flash', L), False), ('flash', (G+'3.7-flash', L), (G+'3.8-flash', L), False), ('flash 3->3.8', (G+'3-flash', L), (G+'3.8-flash', L), False),
     ('E: haiku4.5 high vs haiku5.5 low', (A+'haiku-4.5', H), (A+'haiku-5.5', L), True),
     ('E: luna5.6 high vs luna6 low', (O+'gpt-5.6-luna', H), (O+'gpt-6-luna', L), False),
     ('E: 5.4nano high vs luna5.6 low', (O+'gpt-5.4-nano', H), (O+'gpt-5.6-luna', L), False),
     ('E: 5nano high vs 5.4nano low', (O+'gpt-5-nano', H), (O+'gpt-5.4-nano', L), False),
     ('E: sonnet5.5 high vs sonnet5.6 low', (A+'sonnet-5.5', H), (A+'sonnet-5.6', L), False),
     ('E: sol6 high vs sol6.2 low', (O+'gpt-6-sol', H), (O+'gpt-6.2-sol', L), False),
    ]
    print('PAIRED ACCURACY DIFFERENCES (new minus old), bootstrap over shared tasks')
    for name, a, b, h in pairs:
        n, d, lo, hi = diff(a, b, h)
        sig = 'clear' if lo > 0 or hi < 0 else 'not distinguishable'
        print(f"| {name} | {a[0].split('/')[1]} {a[1][7:]} | {b[0].split('/')[1]} {b[1][7:]} | {n} | {100*d:+.0f} [{100*lo:+.0f}, {100*hi:+.0f}] | {sig} |")
    # old mids at low vs haiku 5.5 harnesses, shared 30
    print('\nolder mid at low minus Haiku 5.5 refine-3 / verify-5 / single-low (shared 30)')
    def bt_core(model, harness, halfonly):
        d = collections.defaultdict(list)
        for r in core:
            if r['model'] == model and r['harness'] == harness and (not halfonly or half(r['taskId'])): d[r['taskId']].append(1.0 if r['correct'] else 0.0)
        return {k: sum(v) / len(v) for k, v in d.items()}
    for m in ['sonnet-4.5', 'sonnet-4.6', 'sonnet-5', 'sonnet-5.5']:
        for hh in ['refine-3', 'single-low']:
            n, d, lo, hi = diff((A+m, L), (A+'haiku-5.5', hh), True)
            print(f"| {m} low vs haiku-5.5 {hh} | {n} | {100*d:+.0f} [{100*lo:+.0f}, {100*hi:+.0f}] |")
    for m in ['gpt-5', 'gpt-5.2', 'gpt-5.4', 'gpt-6-sol']:
        for hh in ['refine-3', 'single-low']:
            n, d, lo, hi = diff((O+m, L), (A+'haiku-5.5', hh), True)
            print(f"| {m} low vs haiku-5.5 {hh} | {n} | {100*d:+.0f} [{100*lo:+.0f}, {100*hi:+.0f}] |")

    # throughput: output tokens per second, median over calls that finished with text
    print('\nTHROUGHPUT (median output tokens per second, successful calls) and latency percentiles')
    def tp(calls, model, harness):
        rows = [c for c in calls if c['model'] == model and c['harness'] == harness and c['ok'] and c['role'] == 'solve' and c['latencyMs'] > 0]
        if not rows: return None
        lat = sorted(c['latencyMs'] / 1000 for c in rows)
        return len(rows), statistics.median(c['outputTokens'] / (c['latencyMs'] / 1000) for c in rows), lat[len(lat) // 2], lat[int(len(lat) * .9)], max(lat)
    order = [A+'haiku-4.5', A+'haiku-5.5', A+'sonnet-4.5', A+'sonnet-4.6', A+'sonnet-5', A+'sonnet-5.5', A+'sonnet-5.6', O+'gpt-4o-mini', O+'gpt-4.1-nano', O+'gpt-5-nano', O+'gpt-5.4-nano', O+'gpt-5.6-luna', O+'gpt-6-luna', O+'gpt-4o', O+'gpt-4.1', O+'gpt-5', O+'gpt-5.2', O+'gpt-5.4', O+'gpt-6-sol', O+'gpt-6.2-sol', G+'2.5-flash', G+'3-flash', G+'3.6-flash', G+'3.7-flash', G+'3.8-flash']
    for m in order:
        for h in [L, H, D]:
            t = tp(ccalls if m in CUR else gcalls, m, h)
            if t: print(f"| {m.split('/')[1]} | {h[7:]} | {t[0]} | {t[1]:.0f} | {t[2]:.0f} | {t[3]:.0f} | {t[4]:.0f} |")

    # flash 2.5 boxed rescoring
    print('\nFLASH 2.5 lenient rescoring (accept \\boxed{...} when there is no ANSWER line)')
    norm = lambda s: re.sub(r'\s+', '', s.lower())
    ok = tot = extra = 0
    for c in gcalls:
        if c['model'] == G+'2.5-flash' and c['harness'] == L:
            tot += 1; ok += 1 if c['correct'] else 0
            if c['answer'] is None:
                m = re.findall(r'\\boxed\{(.*)\}', c['text'][-400:])
                if m and norm(m[-1]) == norm(tasks[c['taskId']]['answer']): extra += 1
    print(f'strict {ok}/{tot}, plus boxed-correct {extra} -> lenient {ok+extra}/{tot}')

    # abstentions: no ANSWER line, by whether the text says it cannot determine
    print('\nNO-ANSWER TEXTS (classified by phrase)')
    def kind(t):
        t = t.lower()
        if 'boxed' in t[-200:]: return 'answer in \\boxed{}'
        if re.search(r"can.t (reliably )?(determine|complete|solve)|unable to|cannot be determined|not (seeing|sufficient)|no valid|inconsistent|do you want|could you|if you can provide|would you", t[-600:]): return 'declined or asked back'
        return 'other'
    cnt = collections.Counter()
    for src, cur in ((gcalls, False), (ccalls, True)):
        for c in src:
            if c['harness'] in (L, H, D) and c['ok'] and c['answer'] is None and c['text'].strip() and (cur == (c['model'] in CUR)) and c['model'] in order and not (c.get('error') or '').startswith('finish'):
                cnt[(c['model'].split('/')[1], c['harness'][7:], kind(c['text']))] += 1
    for k, v in sorted(cnt.items()): print(k, v)
    # timeouts detail
    print('\nTIMEOUT ROWS');
    for c in gcalls:
        if not c['ok']: print(c['model'], c['harness'], c['taskId'], round(c['latencyMs']/1000), round(c['costUsd'], 4))
    print('est timeout cost total', round(sum(c['costUsd'] for c in gcalls if not c['ok']), 3))


part2()
