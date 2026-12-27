// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Reads Synth1 patches (.sy1: name, "color=", "ver=", then "id,value" lines) and turns them into the values of a sound.
(function (api) {
// display texts of the Synth1 chorus knobs: id -> [[knob position 0..1, text], ...]
const E = {"52":[[0,"0.05 msec"],[0.0079,"0.08 msec"],[0.0157,"0.10 msec"],[0.0236,"0.12 msec"],[0.0315,"0.15 msec"],[0.0394,"0.17 msec"],[0.0472,"0.20 msec"],[0.0551,"0.23 msec"],[0.063,"0.26 msec"],[0.0709,"0.29 msec"],[0.0787,"0.33 msec"],[0.0866,"0.37 msec"],[0.0945,"0.41 msec"],[0.1016,"0.45 msec"],[0.1094,"0.50 msec"],[0.1173,"0.55 msec"],[0.1252,"0.61 msec"],[0.1331,"0.66 msec"],[0.1409,"0.73 msec"],[0.1488,"0.79 msec"],[0.1567,"0.87 msec"],[0.1646,"0.94 msec"],[0.1724,"1.02 msec"],[0.1803,"1.11 msec"],[0.1882,"1.20 msec"],[0.1961,"1.30 msec"],[0.2031,"1.41 msec"],[0.211,"1.52 msec"],[0.2189,"1.64 msec"],[0.2268,"1.77 msec"],[0.2346,"1.90 msec"],[0.2425,"2.04 msec"],[0.2504,"2.19 msec"],[0.2583,"2.35 msec"],[0.2661,"2.52 msec"],[0.274,"2.70 msec"],[0.2819,"2.89 msec"],[0.2898,"3.09 msec"],[0.2976,"3.31 msec"],[0.3047,"3.53 msec"],[0.3126,"3.77 msec"],[0.3205,"4.02 msec"],[0.3283,"4.29 msec"],[0.3362,"4.57 msec"],[0.3441,"4.86 msec"],[0.352,"5.17 msec"],[0.3598,"5.50 msec"],[0.3677,"5.85 msec"],[0.3756,"6.21 msec"],[0.3835,"6.60 msec"],[0.3913,"7.00 msec"],[0.3992,"7.43 msec"],[0.4063,"7.87 msec"],[0.4142,"8.35 msec"],[0.422,"8.84 msec"],[0.4299,"9.36 msec"],[0.4378,"9.91 msec"],[0.4457,"10.49 msec"],[0.4535,"11.09 msec"],[0.4614,"11.73 msec"],[0.4693,"12.39 msec"],[0.4772,"13.10 msec"],[0.485,"13.83 msec"],[0.4929,"14.60 msec"],[0.5,"15.12 msec"],[0.5079,"15.35 msec"],[0.5157,"15.59 msec"],[0.5236,"15.83 msec"],[0.5315,"16.06 msec"],[0.5394,"16.30 msec"],[0.5472,"16.54 msec"],[0.5551,"16.77 msec"],[0.563,"17.01 msec"],[0.5709,"17.24 msec"],[0.5787,"17.48 msec"],[0.5866,"17.72 msec"],[0.5945,"17.95 msec"],[0.6016,"18.19 msec"],[0.6094,"18.43 msec"],[0.6173,"18.66 msec"],[0.6252,"18.90 msec"],[0.6331,"19.13 msec"],[0.6409,"19.37 msec"],[0.6488,"19.61 msec"],[0.6567,"19.84 msec"],[0.6646,"20.08 msec"],[0.6724,"20.31 msec"],[0.6803,"20.55 msec"],[0.6882,"20.79 msec"],[0.6961,"21.02 msec"],[0.7031,"21.26 msec"],[0.711,"21.50 msec"],[0.7189,"21.73 msec"],[0.7268,"21.97 msec"],[0.7346,"22.20 msec"],[0.7425,"22.44 msec"],[0.7504,"22.68 msec"],[0.7583,"22.91 msec"],[0.7661,"23.15 msec"],[0.774,"23.39 msec"],[0.7819,"23.62 msec"],[0.7898,"23.86 msec"],[0.7976,"24.09 msec"],[0.8047,"24.33 msec"],[0.8126,"24.57 msec"],[0.8205,"24.80 msec"],[0.8283,"25.04 msec"],[0.8362,"25.28 msec"],[0.8441,"25.51 msec"],[0.852,"25.75 msec"],[0.8598,"25.98 msec"],[0.8677,"26.22 msec"],[0.8756,"26.46 msec"],[0.8835,"26.69 msec"],[0.8913,"26.93 msec"],[0.8992,"27.17 msec"],[0.9063,"27.40 msec"],[0.9142,"27.64 msec"],[0.922,"27.87 msec"],[0.9299,"28.11 msec"],[0.9378,"28.35 msec"],[0.9457,"28.58 msec"],[0.9535,"28.82 msec"],[0.9614,"29.06 msec"],[0.9693,"29.29 msec"],[0.9772,"29.53 msec"],[0.985,"29.76 msec"],[0.9929,"30.00 msec"]],"54":[[0,"0.01 Hz"],[0.0079,"0.02 Hz"],[0.0236,"0.03 Hz"],[0.063,"0.04 Hz"],[0.0866,"0.05 Hz"],[0.1016,"0.06 Hz"],[0.1252,"0.07 Hz"],[0.1331,"0.08 Hz"],[0.1488,"0.09 Hz"],[0.1567,"0.10 Hz"],[0.1724,"0.11 Hz"],[0.1803,"0.12 Hz"],[0.1882,"0.13 Hz"],[0.1961,"0.14 Hz"],[0.2031,"0.15 Hz"],[0.211,"0.16 Hz"],[0.2189,"0.18 Hz"],[0.2268,"0.19 Hz"],[0.2346,"0.21 Hz"],[0.2425,"0.22 Hz"],[0.2504,"0.24 Hz"],[0.2583,"0.26 Hz"],[0.2661,"0.28 Hz"],[0.274,"0.31 Hz"],[0.2819,"0.33 Hz"],[0.2898,"0.36 Hz"],[0.2976,"0.39 Hz"],[0.3047,"0.42 Hz"],[0.3126,"0.45 Hz"],[0.3205,"0.49 Hz"],[0.3283,"0.53 Hz"],[0.3362,"0.57 Hz"],[0.3441,"0.62 Hz"],[0.352,"0.67 Hz"],[0.3598,"0.72 Hz"],[0.3677,"0.78 Hz"],[0.3756,"0.84 Hz"],[0.3835,"0.91 Hz"],[0.3913,"0.99 Hz"],[0.3992,"1.07 Hz"],[0.4063,"1.15 Hz"],[0.4142,"1.25 Hz"],[0.422,"1.35 Hz"],[0.4299,"1.46 Hz"],[0.4378,"1.58 Hz"],[0.4457,"1.70 Hz"],[0.4535,"1.84 Hz"],[0.4614,"1.99 Hz"],[0.4693,"2.15 Hz"],[0.4772,"2.33 Hz"],[0.485,"2.52 Hz"],[0.4929,"2.72 Hz"],[0.5,"2.94 Hz"],[0.5079,"3.18 Hz"],[0.5157,"3.44 Hz"],[0.5236,"3.72 Hz"],[0.5315,"4.02 Hz"],[0.5394,"4.34 Hz"],[0.5472,"4.70 Hz"],[0.5551,"5.08 Hz"],[0.563,"5.49 Hz"],[0.5709,"5.93 Hz"],[0.5787,"6.41 Hz"],[0.5866,"6.93 Hz"],[0.5945,"7.50 Hz"],[0.6016,"8.10 Hz"],[0.6094,"8.76 Hz"],[0.6173,"9.47 Hz"],[0.6252,"10.24 Hz"],[0.6331,"11.07 Hz"],[0.6409,"11.97 Hz"],[0.6488,"12.94 Hz"],[0.6567,"13.99 Hz"],[0.6646,"15.12 Hz"],[0.6724,"16.35 Hz"],[0.6803,"17.68 Hz"],[0.6882,"19.11 Hz"],[0.6961,"20.66 Hz"],[0.7031,"22.34 Hz"],[0.711,"24.15 Hz"],[0.7189,"26.11 Hz"],[0.7268,"28.22 Hz"],[0.7346,"30.51 Hz"],[0.7425,"32.99 Hz"],[0.7504,"35.66 Hz"],[0.7583,"38.55 Hz"],[0.7661,"41.68 Hz"],[0.774,"45.06 Hz"],[0.7819,"48.72 Hz"],[0.7898,"52.67 Hz"],[0.7976,"56.94 Hz"],[0.8047,"61.56 Hz"],[0.8126,"66.55 Hz"],[0.8205,"71.94 Hz"],[0.8283,"77.78 Hz"],[0.8362,"84.09 Hz"],[0.8441,"90.91 Hz"],[0.852,"98.28 Hz"],[0.8598,"106.25 Hz"],[0.8677,"114.87 Hz"],[0.8756,"124.18 Hz"],[0.8835,"134.26 Hz"],[0.8913,"145.14 Hz"],[0.8992,"156.91 Hz"],[0.9063,"169.64 Hz"],[0.9142,"183.40 Hz"],[0.922,"198.27 Hz"],[0.9299,"214.35 Hz"],[0.9378,"231.74 Hz"],[0.9457,"250.53 Hz"],[0.9535,"270.85 Hz"],[0.9614,"292.82 Hz"],[0.9693,"316.56 Hz"],[0.9772,"342.24 Hz"],[0.985,"369.99 Hz"],[0.9929,"400.00 Hz"]],"55":[[0,"-99 %"],[0.0079,"-97 %"],[0.0157,"-96 %"],[0.0236,"-94 %"],[0.0315,"-93 %"],[0.0394,"-91 %"],[0.0472,"-90 %"],[0.0551,"-88 %"],[0.063,"-87 %"],[0.0709,"-85 %"],[0.0787,"-84 %"],[0.0866,"-82 %"],[0.0945,"-80 %"],[0.1016,"-79 %"],[0.1094,"-77 %"],[0.1173,"-76 %"],[0.1252,"-74 %"],[0.1331,"-73 %"],[0.1409,"-71 %"],[0.1488,"-70 %"],[0.1567,"-68 %"],[0.1646,"-67 %"],[0.1724,"-65 %"],[0.1803,"-63 %"],[0.1882,"-62 %"],[0.1961,"-60 %"],[0.2031,"-59 %"],[0.211,"-57 %"],[0.2189,"-56 %"],[0.2268,"-54 %"],[0.2346,"-53 %"],[0.2425,"-51 %"],[0.2504,"-50 %"],[0.2583,"-48 %"],[0.2661,"-46 %"],[0.274,"-45 %"],[0.2819,"-43 %"],[0.2898,"-42 %"],[0.2976,"-40 %"],[0.3047,"-39 %"],[0.3126,"-37 %"],[0.3205,"-36 %"],[0.3283,"-34 %"],[0.3362,"-32 %"],[0.3441,"-31 %"],[0.352,"-29 %"],[0.3598,"-28 %"],[0.3677,"-26 %"],[0.3756,"-25 %"],[0.3835,"-23 %"],[0.3913,"-22 %"],[0.3992,"-20 %"],[0.4063,"-19 %"],[0.4142,"-17 %"],[0.422,"-15 %"],[0.4299,"-14 %"],[0.4378,"-12 %"],[0.4457,"-11 %"],[0.4535,"-9 %"],[0.4614,"-8 %"],[0.4693,"-6 %"],[0.4772,"-5 %"],[0.485,"-3 %"],[0.4929,"-2 %"],[0.5,"0 %"],[0.5079,"2 %"],[0.5157,"3 %"],[0.5236,"5 %"],[0.5315,"6 %"],[0.5394,"8 %"],[0.5472,"9 %"],[0.5551,"11 %"],[0.563,"12 %"],[0.5709,"14 %"],[0.5787,"15 %"],[0.5866,"17 %"],[0.5945,"19 %"],[0.6016,"20 %"],[0.6094,"22 %"],[0.6173,"23 %"],[0.6252,"25 %"],[0.6331,"26 %"],[0.6409,"28 %"],[0.6488,"29 %"],[0.6567,"31 %"],[0.6646,"32 %"],[0.6724,"34 %"],[0.6803,"36 %"],[0.6882,"37 %"],[0.6961,"39 %"],[0.7031,"40 %"],[0.711,"42 %"],[0.7189,"43 %"],[0.7268,"45 %"],[0.7346,"46 %"],[0.7425,"48 %"],[0.7504,"50 %"],[0.7583,"51 %"],[0.7661,"53 %"],[0.774,"54 %"],[0.7819,"56 %"],[0.7898,"57 %"],[0.7976,"59 %"],[0.8047,"60 %"],[0.8126,"62 %"],[0.8205,"63 %"],[0.8283,"65 %"],[0.8362,"67 %"],[0.8441,"68 %"],[0.852,"70 %"],[0.8598,"71 %"],[0.8677,"73 %"],[0.8756,"74 %"],[0.8835,"76 %"],[0.8913,"77 %"],[0.8992,"79 %"],[0.9063,"80 %"],[0.9142,"82 %"],[0.922,"84 %"],[0.9299,"85 %"],[0.9378,"87 %"],[0.9457,"88 %"],[0.9535,"90 %"],[0.9614,"91 %"],[0.9693,"93 %"],[0.9772,"94 %"],[0.985,"96 %"],[0.9929,"97 %"]],"83":[[0,"0.0 : 100.0 msec"],[0.0157,"0.0 : 89.6 msec"],[0.0236,"0.0 : 80.3 msec"],[0.0315,"0.0 : 72.0 msec"],[0.0394,"0.0 : 64.5 msec"],[0.0472,"0.0 : 57.8 msec"],[0.0551,"0.0 : 51.8 msec"],[0.063,"0.0 : 46.4 msec"],[0.0709,"0.0 : 41.6 msec"],[0.0787,"0.0 : 37.3 msec"],[0.0866,"0.0 : 33.4 msec"],[0.0945,"0.0 : 29.9 msec"],[0.1016,"0.0 : 26.8 msec"],[0.1094,"0.0 : 24.0 msec"],[0.1173,"0.0 : 21.5 msec"],[0.1252,"0.0 : 19.3 msec"],[0.1331,"0.0 : 17.3 msec"],[0.1409,"0.0 : 15.5 msec"],[0.1488,"0.0 : 13.9 msec"],[0.1567,"0.0 : 12.5 msec"],[0.1646,"0.0 : 11.2 msec"],[0.1724,"0.0 : 10.0 msec"],[0.1803,"0.0 : 9.0 msec"],[0.1882,"0.0 : 8.0 msec"],[0.1961,"0.0 : 7.2 msec"],[0.2031,"0.0 : 6.4 msec"],[0.211,"0.0 : 5.8 msec"],[0.2189,"0.0 : 5.2 msec"],[0.2268,"0.0 : 4.6 msec"],[0.2346,"0.0 : 4.2 msec"],[0.2425,"0.0 : 3.7 msec"],[0.2504,"0.0 : 3.3 msec"],[0.2583,"0.0 : 3.0 msec"],[0.2661,"0.0 : 2.7 msec"],[0.274,"0.0 : 2.4 msec"],[0.2819,"0.0 : 2.2 msec"],[0.2898,"0.0 : 1.9 msec"],[0.2976,"0.0 : 1.7 msec"],[0.3047,"0.0 : 1.6 msec"],[0.3126,"0.0 : 1.4 msec"],[0.3205,"0.0 : 1.2 msec"],[0.3283,"0.0 : 1.1 msec"],[0.3362,"0.0 : 1.0 msec"],[0.3441,"0.0 : 0.9 msec"],[0.352,"0.0 : 0.8 msec"],[0.3598,"0.0 : 0.7 msec"],[0.3677,"0.0 : 0.6 msec"],[0.3835,"0.0 : 0.5 msec"],[0.3992,"0.0 : 0.4 msec"],[0.4142,"0.0 : 0.3 msec"],[0.4378,"0.0 : 0.2 msec"],[0.4772,"0.0 : 0.1 msec"],[0.5,"0.0 : 0.0 msec"],[0.5079,"0.1 : 0.0 msec"],[0.5315,"0.2 : 0.0 msec"],[0.5709,"0.3 : 0.0 msec"],[0.5945,"0.4 : 0.0 msec"],[0.6094,"0.5 : 0.0 msec"],[0.6252,"0.6 : 0.0 msec"],[0.6409,"0.7 : 0.0 msec"],[0.6488,"0.8 : 0.0 msec"],[0.6567,"0.9 : 0.0 msec"],[0.6646,"1.0 : 0.0 msec"],[0.6724,"1.1 : 0.0 msec"],[0.6803,"1.2 : 0.0 msec"],[0.6882,"1.4 : 0.0 msec"],[0.6961,"1.6 : 0.0 msec"],[0.7031,"1.7 : 0.0 msec"],[0.711,"1.9 : 0.0 msec"],[0.7189,"2.2 : 0.0 msec"],[0.7268,"2.4 : 0.0 msec"],[0.7346,"2.7 : 0.0 msec"],[0.7425,"3.0 : 0.0 msec"],[0.7504,"3.3 : 0.0 msec"],[0.7583,"3.7 : 0.0 msec"],[0.7661,"4.2 : 0.0 msec"],[0.774,"4.6 : 0.0 msec"],[0.7819,"5.2 : 0.0 msec"],[0.7898,"5.8 : 0.0 msec"],[0.7976,"6.4 : 0.0 msec"],[0.8047,"7.2 : 0.0 msec"],[0.8126,"8.0 : 0.0 msec"],[0.8205,"9.0 : 0.0 msec"],[0.8283,"10.0 : 0.0 msec"],[0.8362,"11.2 : 0.0 msec"],[0.8441,"12.5 : 0.0 msec"],[0.852,"13.9 : 0.0 msec"],[0.8598,"15.5 : 0.0 msec"],[0.8677,"17.3 : 0.0 msec"],[0.8756,"19.3 : 0.0 msec"],[0.8835,"21.5 : 0.0 msec"],[0.8913,"24.0 : 0.0 msec"],[0.8992,"26.8 : 0.0 msec"],[0.9063,"29.9 : 0.0 msec"],[0.9142,"33.4 : 0.0 msec"],[0.922,"37.3 : 0.0 msec"],[0.9299,"41.6 : 0.0 msec"],[0.9378,"46.4 : 0.0 msec"],[0.9457,"51.8 : 0.0 msec"],[0.9535,"57.8 : 0.0 msec"],[0.9614,"64.5 : 0.0 msec"],[0.9693,"72.0 : 0.0 msec"],[0.9772,"80.3 : 0.0 msec"],[0.985,"89.6 : 0.0 msec"],[0.9929,"100.0 : 0.0 msec"]]};
const shown = (id, v) => { const k = v / 127; let d = E[id][0][1]; for (const [at, text] of E[id]) if (at <= k + 0.0005) d = text; return d; };
// our delay note values for the Synth1 delay times 1..19 (1/24 beat takes the nearest, 1/16)
const DIVS = [null, 10, 17, 9, 15, 6, 5, 14, 4, 13, 3, 18, 2, 12, 7, 20, 1, 11, 21, 8];
const DEF = { 31:1,32:0,33:14,34:64,0:2,96:1,97:1,45:0,76:0,1:1,2:64,3:81,4:1,5:64,6:0,7:0,8:64,9:0,10:0,11:64,12:0,13:0,71:0,72:64,91:0,95:0,14:1,15:0,16:64,17:32,18:64,19:81,20:14,21:127,22:64,23:0,24:1,25:64,26:64,27:107,28:64,29:107,30:64,59:0,65:1,82:0,35:8,83:66,36:40,37:20,98:64,66:1,64:2,52:64,53:64,54:50,55:64,56:40,60:64,61:64,62:64,63:64,90:64,77:0,38:0,94:16,39:0,74:0,73:0,93:2,75:22,84:64,85:24,92:0,40:12,86:45057,87:44,50:74,88:45057,89:43,51:74,57:1,41:2,42:1,43:64,44:0,67:0,68:0,58:1,46:5,47:1,48:64,49:0,69:0,70:0 };
// semitones the Synth1 pitch knob of oscillator 2 stands for (values 0..135)
const PITCH2 = [-60,-60,-59,-58,-57,-56,-55,-54,-53,-52,-51,-50,-49,-48,-47,-46,-45,-44,-43,-43,-42,-41,-40,-39,-38,-37,-36,-35,-34,-33,-32,-31,-30,-29,-28,-27,-26,-26,-25,-24,-23,-22,-21,-20,-19,-18,-17,-16,-15,-14,-13,-12,-11,-10,-9,-9,-8,-7,-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6,7,8,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,60,61,62,63,64,65,66,67];
// its two fine tune knobs, in cents
const FINE = [[0, -62], [32, -30], [64, 0], [96, 30], [127, 61]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = Math.round;
const lerp = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t[t.length - 1][1]; };
const ADS = (v) => Math.max(1, R(25200 * Math.pow(2, (v - 127) / 8) / 0.9));
// Its decay and release are exponential with a time constant of 0.4735 * 13900 * 3^((v-127)/16) ms (measured on the amp
// envelope; the mod envelope on pitch has the same one). Our Exp envelopes state the time to -60 dB = ln(1000) of those.
const E60 = Math.log(1000);
const EXP = (v) => Math.min(45000, Math.max(5, Math.round(E60 * 0.4735 * 13900 * Math.pow(3, (v - 127) / 16))));
const FM_SPAN = 9.25;
// The original stops the filter envelope at the ends of its cutoff knob (measured: 0.945 semitones per step downwards,
// 0.865 upwards), after velocity has scaled the amount.
// Our static amount is scaled by velocity too, so the limit is raised by that factor (exact at velocity 100).
const VEL100 = 0.787;
const SUS = [[0, 0], [16, 2.9], [32, 7.5], [48, 14.5], [64, 24.2], [80, 37.2], [96, 54.1], [112, 75.3], [127, 100]];
const GAIN = [[0, 0.0005], [16, 0.0171], [32, 0.0441], [48, 0.0847], [64, 0.141], [80, 0.217], [96, 0.316], [112, 0.44], [127, 0.584]];
const RESO = [[0, 0], [14, 14], [32, 29], [48, 42], [64, 54], [80, 68], [96, 79], [110, 89], [120, 93], [127, 160]];
const FM = [[0, 0], [8, 8], [16, 12], [32, 22], [48, 36], [64, 54.5], [80, 71], [96, 87], [112, 103], [127, 118]];   // with FM Track 0
const PITCH = [[0, 0], [16, 216], [32, 516], [64, 1453], [96, 3131], [127, 6000]];
const CUTOCT = [[0, 0], [16, 0.70], [32, 1.29], [64, 2.47], [96, 3.62], [127, 4.70]];
const UNI = [[0, 0], [8, 1.1], [22, 3.3], [64, 13.3], [127, 50]];
const LFO_CUT = 1;   // share of the free cutoff travel a filter LFO at full depth covers
const PORTA = [[0, 0], [32, 56], [64, 205], [96, 579], [127, 1534]];
const CHDEPTH = [[0, 0], [32, 0.021], [64, 0.092], [96, 0.317], [127, 1]];
const PANAMT = [[0, 0], [16, 34], [32, 60], [64, 89], [96, 99], [127, 100]];
// beats per LFO cycle for the synced rate, from its upper value on
const SYNCBEATS = [[0, 64], [6, 48], [10, 36], [14, 32], [18, 24], [22, 18], [26, 16], [30, 12], [36, 9], [40, 8], [44, 6], [48, 4], [52, 3.5], [56, 3], [60, 2], [64, 1.75], [70, 1.5], [74, 4 / 3], [78, 1], [82, 0.875], [86, 0.75], [90, 2 / 3], [94, 0.5], [100, 0.375], [104, 1 / 3], [108, 0.25], [112, 1 / 6], [116, 0.125], [120, 1 / 12], [124, 1 / 24]];
const syncBeats = (v) => SYNCBEATS.filter((x) => x[0] <= v).pop()[1];
// the one insert effect of the original onto our distortion, ring modulator or compressor
const RINGHZ = (v) => 93 * Math.pow(3.1, (v - 64) / 16);
const COMPATT = [[0, 1], [64, 100], [127, 2000]];
// Its waves are not as loud against the saw as ours; the factor is the same for the level and for the depth as FM modulator.
// wave: our number (0 sine, 1 saw, 3 triangle, 4 pulse, 8 noise), width in %.
const PULSE = [[5, 0.93], [10, 0.9], [25, 0.75], [50, 0.5]];
const waveGain = (wave, width) => (wave === 4 ? lerp(PULSE, Math.min(width, 100 - width)) : { 0: 0.84, 3: 0.84, 8: 1.78 }[wave] || 1);
// our FM amount (0..1.25) for the same amount with a modulation index times k
const fmScaled = (amount, k) => { const i = (amount <= 0.5 ? 8 * amount * amount : 2 * Math.pow(2, 8 * amount - 4)) * k; return i <= 2 ? Math.sqrt(i / 8) : (Math.log2(i / 2) + 4) / 8; };

function fxMap(p, type, c1, c2, lv) {
  const db = (x) => clamp(R(20 * Math.log10(Math.max(x, 1) / 127)), -24, 12);
  // the distortions are types of their own: drive knob, tone as the corner of its resonant low-pass, and the level of the
  // original, which lies behind its volume knob
  if (type <= 2) Object.assign(p, { fxDistOn: 1, fxDistType: 4 + type, fxDist: R(1 + c1 / 127 * 99), fxDistRef: R((p.fxLevel + FULL_SCALE_DB) * 10) / 10, fxDistTone: clamp(R(16000 * Math.pow(2, (c2 - 127) / 23.85)), 200, 20000) /* never off, measured */, fxDistLevel: db(lv), fxDistMix: 100 });
  else if (type === 3) Object.assign(p, { fxDistOn: 1, fxDistType: 7, fxDist: R(1 + c2 / 127 * 99), fxDistHold: c1 + 1, fxDistRef: R((p.fxLevel + FULL_SCALE_DB) * 10) / 10, fxDistTone: 20000, fxDistLevel: 0, fxDistMix: R(lv / 127 * 100) });
  else if (type === 4) Object.assign(p, { fxRingOn: 1, fxRing: R(lv / 127 * 100), fxRingHz: clamp(R(RINGHZ(c1)), 1, 8000) });
  // its compressor (measured): drive knob = 0.236 dB per step in front of a fixed ceiling, level knob = 0.236 dB per step
  // behind it. Its input includes the patch volume, ours does not: that goes into the threshold, hence the amount.
  else if (type === 5) Object.assign(p, { fxCompOn: 1, fxComp: clamp(R((9.7 + 0.236 * c1 + p.fxLevel + FULL_SCALE_DB) / 30 * 100), 0, 200), fxCompAtt: clamp(R(lerp(COMPATT, c2)), 1, 2000), fxCompLevel: clamp(R(-7.5 + 0.236 * c1 + 0.236 * (lv - 64)), -48, 40) });
  else if (type <= 9) Object.assign(p, { fxPhOn: 1, fxPhStages: [2, 4, 8, 12][type - 6], fxPhCenter: c1 ? 1270 : 254, fxPhTri: 1, fxPhSpread: 0, fxPhRate: clamp(R(64 * Math.pow(2, (c2 - 64) / 12.9)), 2, 2000), fxPhDepth: clamp(R(c1 / 127 * 3.27 / 3 * 100), 0, 110) /* measured: c1 / 127 * 3.27 octaves each way */, fxPhMix: 100, fxPhFb: clamp(R((2 * lv / 127 - 1) * 100), -97, 97) }); // its level knob is the feedback; dry and wet are fixed halves
}

// added to the level from the volume knob: a full oscillator of the original is this much louder than one of ours (dB)
const FULL_SCALE_DB = 15;

function parse(text) {
  const lines = String(text).split(/\r?\n/), raw = { ...DEF };
  let count = 0;
  for (const l of lines) { const m = l.match(/^(\d+),(-?\d+)$/); if (m) { raw[+m[1]] = +m[2]; ++count; } }
  return count < 10 ? null : { name: (lines[0] || '').trim(), raw };
}

/** {name, p, fx} or null if the text is no patch. range(id) -> [min, max] of a slider, or null. */
function convert(text, range) {
  const patch = parse(text);
  if (!patch) return null;
  const raw = patch.raw;
  const g = (i) => raw[i], c = (i) => (g(i) - 64) / 63;
  const cutTop = [0, 2, 3].includes(g(14)) ? 20000 : 16000;   // the 12 dB filters of the original go higher
  const fine = R(lerp(FINE, g(72))), semi = PITCH2[clamp(g(2), 0, PITCH2.length - 1)], oct = clamp(R(semi / 12), -4, 4), rest = clamp(semi - 12 * oct, -12, 12);
  const beyond = 100 * (semi - 12 * oct - rest);   // more than three octaves: the rest goes into the detune in cents
  const wave = [0, 1, 4, 3], subWave = [0, 3, 1, 2], mix = g(5);
  const p = {
    synOsc1On: 1, synOsc2On: 1, synOsc3On: 0, synLfoDepth: 0, synAftertouch: 0, synMono: g(38) > 0 ? 1 : 0, synLegato: g(38) === 2 ? 1 : 0, synPoly: clamp(g(94), 1, 32),
    synOsc1: wave[g(0)], synOsc2: [1, 1, 4, 3, 8][g(1)] ?? 1, synOsc1Width: clamp(R(g(8) / 254 * 100), 5, 95), synOsc2Width: clamp(R(g(8) / 254 * 100), 5, 95),
    synOsc1Lvl: R(100 * (127 - mix) / 127), synOsc2Lvl: R(100 * mix / 127),
    synOsc2Oct: oct, synOsc2Pitch: rest, synOsc1Detune: fine, synDetune: fine + R(lerp(FINE, g(3))) + beyond, synPitch: clamp(g(9), -24, 24),
    synSync: g(6), synRingOsc: g(7), synFmTrack: 0, synEnvExp: 1, synOsc1Super: R(g(76) / 127 * 140), synPhase: g(91) ? R((g(91) - 1) / 252 * 100) || 100 : 0 /* 0 = free; else a restart with osc 2 that far ahead, 100 % = together */,
    synFiltMode: ([9, 0, 10, 11, 7, 7][g(14)] ?? 0), synCutoff: clamp(R(613.6 * Math.pow(2, (g(19) - 64) / 12.75)), 16, cutTop), synReso: R(g(14) === 1 || g(14) > 3 ? lerp(RESO, g(20)) : g(20) / 127 * 100), synDrive: 50, synSatPost: 1 /* the original saturates behind its filter */, synSat: R(g(23) / 127 * 1000) / 10,
    synFAmt: clamp(R((g(21) - 64) * 1.89), -Math.min(120, R(0.945 * g(19) / (g(24) ? VEL100 : 1))), Math.min(120, R(0.865 * (127 - g(19)) / (g(24) ? VEL100 : 1)))), synFAtt: ADS(g(15)), synFDec: EXP(g(16)), synFSus: R(g(17) / 127 * 100), synFRel: EXP(g(18)),
    synKeyTrack: R(lerp([[0, 0], [64, 57.6], [127, 98]], g(22))), synVelCut: 0, synVelFEnv: g(24) ? 100 : 0, synCtlWideRate: 1, synWheelVib: 0,
    synAAtt: ADS(g(25)), synADec: EXP(g(26)), synASus: R(lerp(SUS, g(27))), synRel: EXP(g(28)),
    fxLevel: clamp(R(20 * Math.log10(lerp(GAIN, g(29)) / lerp(GAIN, 107))), -30, 48), synVelAmpCurve: 0, synVelAmpDb: R(g(30) / 127 * 300) / 10,
    synPan: R(clamp(c(90), -1, 1) * 100), synGlide: R(lerp(PORTA, g(39))), synGlideAuto: g(74), synBendRange: g(40),
    fxRevOn: 0, fxRevMix: 0,
  };
  const fmK = waveGain(p.synOsc2, p.synOsc2Width);
  const FM_AT = (knob) => (fmK === 1 || p.synOsc2 === 8 ? lerp(FM, knob) : 100 * fmScaled(lerp(FM, knob) / 100, fmK));
  p.synFm = R(FM_AT(g(45)));

  if (g(73)) Object.assign(p, { synUniVoices: clamp(g(93), 2, 8), synUniDetune: R(lerp(UNI, g(75))), synUniSpread: R(clamp(c(84), -1, 1) * 100), synUniInt: clamp(g(85) - 24, -24, 24), synUniPhase: R(g(92) / 127 * 100) });
  // "ring": the product osc 1 x 2 takes the place of osc 2 on the mix knob. Our crossfade to the product says that with
  // osc 1 fully up, osc 2 off and the mix knob as Ring Mix.
  if (g(7)) Object.assign(p, { synOsc1Lvl: 100, synOsc2Lvl: 0, synRingMix: R(100 * mix / 127) });
  // sub oscillator of oscillator 1 -> oscillator 3: together they take the level oscillator 1 had
  if (g(95) > 0 && p.synOsc1Lvl > 0) {
    const s = 4 * g(95) / 127, share = p.synOsc1Lvl;
    Object.assign(p, { synOsc3On: 1, synOsc3Wave: subWave[g(96)] ?? 3, synOsc3Oct: g(97) ? -1 : 0, synOsc3Detune: fine, synOsc3Super: p.synOsc1Super, synOsc1Lvl: R(share / (1 + s)), synOsc3Level: R(share * s / (1 + s)) });
  }
  // its key tracking turns around the C below middle C, ours around middle C: one octave of tracking goes onto the cutoff
  p.synCutoff = clamp(R(p.synCutoff * Math.pow(2, p.synKeyTrack / 100)), 16, cutTop);
  // modulation envelope -> Env 3
  if (g(10) && g(11) !== 64) Object.assign(p, { synE3DestA: [9, 23, 19][g(71)], synE3AmtA: R(clamp(c(11), -1, 1) * 100), synE3Att: ADS(g(12)), synE3Dec: EXP(g(13)), synE3Sus: 0, synE3Rel: EXP(g(13)) });
  // LFOs
  const ctl = [[g(86), g(87), g(50)], [g(88), g(89), g(51)]];
  [['synL1', 57, 41, 42, 43, 44, 67, 68, 'synLfoRate'], ['synL2', 58, 46, 47, 48, 49, 69, 70, 'synL2Rate']].forEach((k, n) => {
    const [pre, on, dest, type, speed, depth, sync, key, rate] = k, d = g(depth) / 127;
    const wheelDepth = n === 0 && ctl.some((x) => x[0] === 45057 && x[1] === 44 && x[2] > 64);
    if (!g(on) || (d === 0 && !wheelDepth)) { p[pre + 'On'] = 0; return; }
    const map = { 1: [[9, 'pitch']], 2: [[12, 'pitch'], [9, 'pitch']], 3: [[16, 'lin']], 4: [[17, 'lin']], 5: [[19, 'lin']], 6: [[23, 'lin']], 7: [[21, 'lin']] }[g(dest)];
    if (!map) { p[pre + 'On'] = 0; return; }
    p[pre + 'On'] = 1; p[pre + 'Shape'] = [5, 1, 3, 4, 6, 0][g(type)]; p[pre + 'Trig'] = g(key) ? 1 : 0;
    if (g(sync)) { p[pre + 'BeatsExt'] = Math.round(syncBeats(g(speed)) * 24) / 8; }
    else p[rate] = clamp(R(332 * Math.pow(2, (g(speed) - 64) / 12.03)), 1, 10000);
    map.forEach(([t, law], i) => { const ab = i ? 'B' : 'A'; p[pre + 'Dest' + ab] = t; p[pre + 'Amt' + ab] = R((law === 'pitch' ? lerp(PITCH, g(depth)) / 60 : (t === 16 ? lerp(CUTOCT, g(depth)) / 8 * 100 : 100 * d)) * 100) / 100; });
    // a hard switching shape on cutoff or level clicks without smoothing
    if ([2, 3, 4, 5].includes(p[pre + 'Shape']) && map.some(([t]) => t === 16 || t === 17)) p[pre + 'Smooth'] = 8;
  });
  // width, FM and pan under an LFO: the original moves from the set value towards the far end by the depth
  for (const [pre, depth] of [['synL1', 44], ['synL2', 49]]) {
    if (p[pre + 'On'] !== 1) continue;
    const d = g(depth) / 127, t = p[pre + 'DestA'];
    if (t === 19) { const w = g(8) / 254 * 100; p.synOsc1Width = p.synOsc2Width = clamp(R(w + (50 - w) * d), 5, 95); p[pre + 'AmtA'] = Math.min(100, R(d * 111)); }
    // FM only goes up from the knob
    if (t === 23) { const lo = FM_AT(g(45)), hi = FM_AT(g(45) + (127 - g(45)) * d); p.synFm = R((lo + hi) / 2); p[pre + 'AmtA'] = R((hi - lo) / 2); }
    if (t === 21) p[pre + 'AmtA'] = R(lerp(PANAMT, g(depth)));
  }
  // direction of the waves: the triangle of the original starts at the bottom of the cycle, ours at the top; on level and
  // pan the original runs upside down (saw rising, square low first, triangle like ours)
  for (const pre of ['synL1', 'synL2']) {
    if (p[pre + 'On'] !== 1) continue;
    const inverted = p[pre + 'DestA'] === 17 || p[pre + 'DestA'] === 21, shape = p[pre + 'Shape'];
    if ((shape === 1 && !inverted) || (shape === 3 && inverted)) p[pre + 'Phase'] = 180;
    if (shape === 5 && inverted) p[pre + 'Shape'] = 2;
  }
  // the filter LFO of the original only opens: from the cutoff knob towards its top by the depth. Ours swings around
  // its base in octaves (100 % = 4 up and down), so the base sits in the middle of that range.
  for (const [pre, depth] of [['synL1', 44], ['synL2', 49]]) {
    if (p[pre + 'On'] !== 1 || p[pre + 'DestA'] !== 16) continue;
    const oct = Math.min(8, (127 - g(19)) * (g(depth) / 127) * LFO_CUT / 12.75);
    p[pre + 'AmtA'] = R(oct / 8 * 10000) / 100;
    p.synCutoff = clamp(R(p.synCutoff * Math.pow(2, oct / 2)), 16, cutTop);
  }
  let slot = 0;
  for (const [src, as, sens] of ctl) {
    const dest = { 44: 24, 43: 25, 19: 16, 20: 1, 45: 23 }[as];
    const s = R(clamp((sens - 64) / 63, -1, 1) * 100);
    const source = src === 45057 ? 1 : (src === 53248 ? 2 : 0);
    if (!dest || !source || !s || (dest >= 24 && p.synL1On !== 1)) continue;
    ++slot; Object.assign(p, { ['synC' + slot + 'Src']: source, ['synC' + slot + 'Dest']: dest, ['synC' + slot + 'Amt']: s });
  }
  // chorus
  if (g(66) && g(56) > 0) Object.assign(p, { fxChorusOn: 1, fxChorusMix: R(Math.atan(g(56) / 127) * 400 / Math.PI), fxChorusTime: clamp(R(parseFloat(shown(52, g(52))) * 10), 5, 300), fxChorusDepth: clamp(R(parseFloat(shown(52, g(52))) * 10 * lerp(CHDEPTH, g(53))), 0, 300), fxChorusRate: clamp(R(parseFloat(shown(54, g(54))) * 100), 1, 40000), fxChorusFb: parseInt(shown(55, g(55)), 10), fxChorusVoices: clamp(g(64), 1, 4) });
  else Object.assign(p, { fxChorusOn: 0, fxChorusMix: 0 });
  // its chorus gets louder with mix and feedback, more than ours does
  if (p.fxChorusOn) p.fxLevel += R(g(56) / 127 * (3.2 + 6 * Math.abs(p.fxChorusFb) / 99));
  // echo
  if (g(65) && g(37) > 0) {
    const t = g(35);
    Object.assign(p, { fxDelayOn: 1, fxDelayMix: R(Math.min(100, g(37) / 64 * 100)), fxDelayFb: R(g(82) === 2 ? Math.sqrt(g(36) / 127) * 100 : g(36) / 127 * 100) /* ping-pong: one round trip there is two here */, fxDelaySpread: (([l, r]) => R(r - l))(shown(83, g(83)).split(':').map(parseFloat)), fxDelayStereo: 1, fxDelayDamp: 0, fxDelayPP: g(82) === 2 ? 100 : 0, fxDelayCross: g(82) === 1 ? 1 : 0 });
    if (t === 0) p.fxDelayTime = 0.1; else p.fxDelaySync = DIVS[Math.min(t, 19)];
    if (g(98) < 64) p.fxDelayTone = clamp(R(200 * Math.pow(10.5, g(98) / 32)), 200, 20000);
    if (g(98) > 64) p.fxDelayLowCut = clamp(R(270 * Math.pow(28, (g(98) - 96) / 31)), 20, 8000);
  } else Object.assign(p, { fxDelayOn: 0, fxDelayMix: 0 });
  // equalizer
  if (g(62) !== 64 || g(60) !== 64) Object.assign(p, { fxEqOn: 1, fxEqTone: R(clamp(c(60), -1, 1) * 100), fxEqFreq: R(50 * Math.pow(320, g(61) / 127)), fxEqLevel: clamp(R(c(62) * 25), -24, 24), fxEqQ: R(3 * Math.pow(80 / 3, g(63) / 127)) });
  if (g(77)) fxMap(p, g(78), g(79), g(80), g(81));
  // Env 3 on FM: the amount is added in knob units of the FM table
  // It is one exponential envelope: pitch and pulse width read it as it is (our curved shape), FM reads its logarithm,
  // a straight line that reaches zero after FM_SPAN time constants (measured: 9.25, about 80 dB).
  if (p.synE3DestA === 23) {
    // upwards it covers the rest of the knob's travel, downwards the part below it (measured)
    const up = Math.min(1, (g(11) - 64) / 63), to = g(11) >= 64 ? g(45) + (127 - g(45)) * up : g(45) * (1 + c(11));
    p.synE3AmtA = R(FM_AT(clamp(to, 0, 127)) - p.synFm);
    p.synE3Lin = 100; p.synE3Dec = p.synE3Rel = Math.min(45000, R(FM_SPAN / E60 * p.synE3Dec));
  }
  // ring modulation on: the original has no FM, whatever its knob, envelope and LFOs say
  if (g(7)) {
    p.synFm = 0;
    for (const pre of ['synL1', 'synL2', 'synE3']) if (p[pre + 'DestA'] === 23) p[pre + 'AmtA'] = 0;
  }
  if (!g(7)) {
    const parts = [['synOsc1Lvl', waveGain(p.synOsc1, p.synOsc1Width)], ['synOsc2Lvl', waveGain(p.synOsc2, p.synOsc2Width)]];
    if (p.synOsc3On) parts.push(['synOsc3Level', waveGain(p.synOsc3Wave === 2 ? 4 : p.synOsc3Wave, 50)]);
    // a level above the end of our sliders goes into the output level instead
    const top = Math.max(1, ...parts.map(([id, k]) => p[id] * k / 100));
    for (const [id, k] of parts) p[id] = R(p[id] * k / top);
    p.fxLevel += R(20 * Math.log10(top));
  }
  p.fxLevel += FULL_SCALE_DB;
  // the pitch amounts above are shares of five octaves
  const pitched = (d) => d === 9 || d === 12;
  if (['synL1', 'synL2'].some((l) => p[l + 'On'] === 1 && (pitched(p[l + 'DestA']) || pitched(p[l + 'DestB']))) || pitched(p.synE3DestA)) p.synPitchRange = 5;
  if (range) for (const k of Object.keys(p)) { const r = range(k); if (r) p[k] = clamp(p[k], r[0], r[1]); }
  // the arpeggiator: mode 1..4, octaves 0..3, note value as in our list, gate 0..127
  if (g(59)) Object.assign(p, { synArpOn: 1, synArpMode: clamp(g(31) - 1, 0, 3), synArpOct: clamp(g(32) + 1, 1, 4), synArpBeat: clamp(g(33), 0, 18), synArpGate: clamp(Math.round(g(34) / 127 * 100), 0, 100) });
  return { name: patch.name, p, fx: !!g(77) };
}
api.convert = convert;
api.fxMap = fxMap;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.synth1 = {}));
