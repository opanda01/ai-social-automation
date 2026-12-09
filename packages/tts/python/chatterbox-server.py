"""Chatterbox voice server for social-inter-box.

Loads the model ONCE, then answers requests, one JSON object per line.
  stdin  -> {"id": 1, "text": "...", "lang": "tr", "out": "a.wav", "exaggeration": 0.5, "cfg_weight": 0.5, "temperature": 0.8}
  stdout <- {"event": "ready", "device": "cuda", "model": "v3", "sr": 24000}
            {"id": 1, "ok": true, "seconds": 3.2}  or  {"id": 1, "ok": false, "error": "..."}
Everything else the libraries print goes to stderr, so stdout carries only the protocol.

Usage: python chatterbox-server.py --reference ref.wav [--device auto|cuda|mps|cpu] [--model v3]
"""
import argparse
import inspect
import json
import sys
import time

# Keep stdout clean for the protocol: library prints go to stderr
proto = sys.stdout
sys.stdout = sys.stderr


def send(obj):
    proto.write(json.dumps(obj, ensure_ascii=False) + "\n")
    proto.flush()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--reference", required=True, help="WAV of the voice to clone (your own voice)")
    ap.add_argument("--device", default="auto")
    ap.add_argument("--model", default="v3", help="multilingual T3 model, e.g. v3 (ignored by versions that only have one)")
    args = ap.parse_args()

    try:
        import torch
        import torchaudio as ta
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS

        device = args.device
        if device == "auto":
            device = "cuda" if torch.cuda.is_available() else ("mps" if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available() else "cpu")

        kwargs = {}
        model_name = "default"
        if "t3_model" in inspect.signature(ChatterboxMultilingualTTS.from_pretrained).parameters:
            kwargs["t3_model"] = args.model
            model_name = args.model
        model = ChatterboxMultilingualTTS.from_pretrained(device=device, **kwargs)
        model.prepare_conditionals(args.reference)  # the voice is read once, not per line
    except Exception as e:  # noqa: BLE001 - anything here means the server cannot start
        send({"event": "fatal", "error": f"{type(e).__name__}: {e}"})
        return 1

    send({"event": "ready", "device": device, "model": model_name, "sr": model.sr})

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        rid = None
        try:
            req = json.loads(line)
            rid = req.get("id")
            started = time.time()
            wav = model.generate(
                req["text"],
                language_id=req.get("lang", "en"),
                exaggeration=req.get("exaggeration", 0.5),
                cfg_weight=req.get("cfg_weight", 0.5),
                temperature=req.get("temperature", 0.8),
            )
            peak = float(wav.abs().max())
            if peak > 0:
                wav = wav * min(1.0, 0.9 / peak)  # no clipping crackle
            ta.save(req["out"], wav.cpu(), model.sr)
            send({"id": rid, "ok": True, "seconds": round(time.time() - started, 2)})
        except Exception as e:  # noqa: BLE001 - one bad line must not stop the server
            send({"id": rid, "ok": False, "error": f"{type(e).__name__}: {e}"})
    return 0


if __name__ == "__main__":
    sys.exit(main())
