"""Feasibility probe only: runs Gemma 4 E2B/E4B (LiteRT-LM .litertlm, CPU) on a GitHub runner against
frozen SEQ Weather prompts. HOST CPU RESULTS — not phone performance, not Dennis AI Core, not a benchmark."""
import hashlib, json, os, platform, sys, time
import litert_lm as L
from huggingface_hub import HfApi, hf_hub_download

REPOS = {"E2B": "litert-community/gemma-4-E2B-it-litert-lm", "E4B": "litert-community/gemma-4-E4B-it-litert-lm"}
PROMPTS = sys.argv[1:]
api = HfApi()

def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""): h.update(b)
    return h.hexdigest()

print("HOST", platform.platform(), "| CPUs", os.cpu_count(), "| litert-lm", L.__dict__.get("__version__", "?"))
print("NOTE: host CPU inference on a GitHub runner. Not phone performance, not Dennis AI Core, not evidence of on-device behaviour.")
for name, repo in REPOS.items():
    files = [f for f in api.list_repo_files(repo) if f.endswith(".litertlm")]
    print(f"\n#### {name} repo {repo} .litertlm files: {files}")
    generic = [f for f in files if "/" not in f and not any(k in f.lower() for k in ("qualcomm", "mediatek", "web", "npu", "sm8", "mt6"))]
    if not generic: print("no generic file; skipping"); continue
    fn = generic[0]
    t = time.time(); path = hf_hub_download(repo, fn); dl = time.time() - t
    print(f"MODEL {name}: {fn} | {os.path.getsize(path):,} bytes | sha256 {sha256(path)} | download {dl:.0f}s")
    t = time.time()
    eng = L.Engine(path, backend=L.Backend.CPU, max_num_tokens=2048, enable_benchmark=True)
    print(f"ENGINE load {time.time()-t:.1f}s (context 2048 tokens, CPU)")
    for pf in PROMPTS:
        prompt = open(pf, encoding="utf-8").read()
        for maxout in (256, 512):
            conv = eng.create_conversation(max_output_tokens=maxout, sampler_config=L.SamplerConfig(seed=1))
            t = time.time()
            try:
                r = conv.send_message(prompt)
                text = r["content"][0]["text"] if isinstance(r, dict) else str(r)
                err = None
            except Exception as e:
                text, err = "", repr(e)
            wall = time.time() - t
            try: b = conv.get_benchmark_info(); bi = dict(prefill_tokens=b.last_prefill_token_count, prefill_tps=round(b.last_prefill_tokens_per_second,1), decode_tokens=b.last_decode_token_count, decode_tps=round(b.last_decode_tokens_per_second,1), ttft_s=round(b.time_to_first_token_in_second,2))
            except Exception as e: bi = {"unavailable": repr(e)}
            print(f"\n== RUN {name} max_output {maxout} prompt {os.path.basename(pf)} ({len(prompt)} chars) wall {wall:.1f}s stats {json.dumps(bi)} error {err}")
            print("hit output limit" if isinstance(bi.get('decode_tokens'), int) and bi['decode_tokens'] >= maxout else "stopped before output limit (or unknown)")
            print("---- TEXT (verbatim)\n" + text + "\n---- END")
            conv.close()
    eng.close()
