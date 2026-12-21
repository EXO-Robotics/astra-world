"""Rebuild the private embedded launch track from the original EXO takes."""
from pathlib import Path
import subprocess
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / 'assets'
RATE = 44100
mix = np.zeros((RATE * 24, 2))

def cue(name, start, gain, pan=0, trim=0, fade_in=.004, fade_out=.12):
    src = ROOT / 'launch-audio' / name
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(src),
                                    '-ar', str(RATE), '-f', 'f32le', '-'])
    channels = 1 if src.suffix == '.mp3' else 2
    x = np.frombuffer(data, dtype='<f4').reshape(-1, channels)
    pos = round(RATE * start)
    x = x[round(RATE * trim):][:len(mix) - pos]
    t = np.arange(len(x)) / RATE
    def fade(v):
        return np.sin(np.pi * .5 * np.clip(v, 0, 1))**2
    volume = fade(t / fade_in) * fade((len(x) / RATE - t) / fade_out)
    # Preserve stereo effects. A subtle level bias follows the crossing.
    mix[pos:pos+len(x)] += x * gain * volume[:, None] * [1-max(0, pan), 1+min(0, pan)]

cue('captain_scene_take_3.mp3', 1.18, .95, -.065, fade_out=.035)
cue('ship_doors.wav', 18.86, .46)
cue('lava_crackle.wav', 19.04, .29, trim=4.4, fade_in=.96, fade_out=.7)
cue('lava_eruption.wav', 20.08, .42, -.13, fade_in=.04)
cue('shark_breach.wav', 20.34, .78, .29, trim=.56, fade_in=.15)
cue('shark_bite.wav', 21.49, .89, -.18)
cue('shark_reentry.wav', 22.09, .71, -.36, fade_out=.61)

mix *= min(1, .89/np.abs(mix).max())
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','2',
                '-i','pipe:0','-c:a','libmp3lame','-b:a','192k',str(ROOT/'briefing.mp3')],
               input=mix.astype('<f4').tobytes(), check=True)
