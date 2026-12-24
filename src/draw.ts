// Canvas drawings shared by the play screens: tiffins, homes, the cycle, and what's on the road.
import { CODE_COLORS } from "./types";
import { rr } from "./kit/loop";

export const INK = "#1D2440";
export const CREAM = "#FBF4E6";

/** A stacked steel tiffin with a coloured lid and its code. (x, y) is the bottom centre. */
export function tiffin(c: CanvasRenderingContext2D, x: number, y: number, w: number, code: string, alpha = 1): void {
  const h = w * 1.15;
  const lid = CODE_COLORS[code[0]] || INK;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y - h);
  // handle
  c.strokeStyle = "#5E6478";
  c.lineWidth = w * 0.07;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(w * -0.22, w * 0.18);
  c.bezierCurveTo(w * -0.22, w * -0.12, w * 0.22, w * -0.12, w * 0.22, w * 0.18);
  c.stroke();
  // lid
  c.fillStyle = lid;
  rr(c, -w * 0.4, w * 0.14, w * 0.8, w * 0.14, w * 0.05);
  c.fill();
  // three steel layers
  const layers = ["#D3D9DE", "#C2C9CF", "#D3D9DE"];
  layers.forEach((col, i) => {
    c.fillStyle = col;
    rr(c, -w * 0.48, w * 0.26 + i * w * 0.29, w * 0.96, w * 0.29, w * 0.1);
    c.fill();
  });
  c.fillStyle = "rgba(255,255,255,0.7)";
  rr(c, -w * 0.4, w * 0.31, w * 0.1, w * 0.2, w * 0.05);
  c.fill();
  if (code) {
    c.fillStyle = INK;
    c.font = `800 ${Math.round(w * 0.3)}px "Baloo 2", sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(`${code[0]}·${code.slice(1)}`, w * 0.05, w * 0.43);
  }
  c.restore();
}

export function house(c: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string, done: boolean): void {
  c.save();
  c.translate(x, y);
  c.fillStyle = done ? "#C9D8C5" : fill;
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-s, -s * 0.1);
  c.lineTo(0, -s);
  c.lineTo(s, -s * 0.1);
  c.lineTo(s * 0.8, -s * 0.1);
  c.lineTo(s * 0.8, s * 0.8);
  c.lineTo(-s * 0.8, s * 0.8);
  c.lineTo(-s * 0.8, -s * 0.1);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = done ? "#8FB38A" : INK;
  rr(c, -s * 0.22, s * 0.25, s * 0.44, s * 0.55, 2);
  c.fill();
  c.restore();
}

export function cyclist(c: CanvasRenderingContext2D, x: number, y: number, s: number, angle = 0): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.strokeStyle = INK;
  c.lineWidth = s * 0.12;
  c.beginPath();
  c.arc(-s * 0.55, s * 0.35, s * 0.32, 0, Math.PI * 2);
  c.arc(s * 0.55, s * 0.35, s * 0.32, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.moveTo(-s * 0.55, s * 0.35);
  c.lineTo(-s * 0.1, -s * 0.1);
  c.lineTo(s * 0.4, -s * 0.1);
  c.lineTo(s * 0.55, s * 0.35);
  c.stroke();
  // rider
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.arc(0, -s * 0.75, s * 0.28, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // white cap (the dabbawala's Gandhi topi)
  c.fillStyle = "#FFFFFF";
  rr(c, -s * 0.26, -s * 1.1, s * 0.52, s * 0.18, 3);
  c.fill();
  c.stroke();
  // crate on the carrier
  c.fillStyle = "#C23B27";
  rr(c, -s * 0.95, -s * 0.35, s * 0.5, s * 0.36, 3);
  c.fill();
  c.restore();
}

/** Top-down rider for the delivery run, centred on (x, y). */
export function rider(c: CanvasRenderingContext2D, x: number, y: number, s: number, tilt: number, flash: boolean): void {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.fillStyle = INK;
  rr(c, -s * 0.12, -s * 0.9, s * 0.24, s * 1.8, s * 0.12);
  c.fill();
  c.fillStyle = flash ? "#FF8A7A" : "#C23B27";
  rr(c, -s * 0.42, s * 0.2, s * 0.84, s * 0.6, 5);
  c.fill();
  c.fillStyle = "#D3D9DE";
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(-s * 0.22 + i * s * 0.22, s * 0.5, s * 0.1, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#FFFFFF";
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(0, -s * 0.15, s * 0.36, s * 0.3, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.restore();
}

export function obstacle(c: CanvasRenderingContext2D, kind: string, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.strokeStyle = INK;
  c.lineWidth = 2;
  if (kind === "cow") {
    c.fillStyle = "#F4EFE6";
    c.beginPath();
    c.ellipse(0, 0, s * 0.42, s * 0.8, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = "#6B4A3A";
    c.beginPath();
    c.ellipse(s * 0.12, s * 0.15, s * 0.16, s * 0.2, 0.4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#F4EFE6";
    c.beginPath();
    c.ellipse(0, -s * 0.9, s * 0.24, s * 0.26, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.strokeStyle = "#8A6A2A";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-s * 0.18, -s * 1.05);
    c.lineTo(-s * 0.34, -s * 1.2);
    c.moveTo(s * 0.18, -s * 1.05);
    c.lineTo(s * 0.34, -s * 1.2);
    c.stroke();
  } else if (kind === "auto") {
    c.fillStyle = "#F2C14E";
    rr(c, -s * 0.5, -s * 0.85, s, s * 1.7, s * 0.3);
    c.fill();
    c.stroke();
    c.fillStyle = "#2E3A2A";
    rr(c, -s * 0.4, -s * 0.2, s * 0.8, s * 0.9, s * 0.2);
    c.fill();
    c.fillStyle = "#9CC4E8";
    rr(c, -s * 0.32, -s * 0.7, s * 0.64, s * 0.32, 4);
    c.fill();
  } else if (kind === "cart") {
    c.fillStyle = "#A8743C";
    rr(c, -s * 0.5, -s * 0.7, s, s * 1.3, 4);
    c.fill();
    c.stroke();
    c.fillStyle = "#E85D3A";
    c.beginPath();
    c.arc(-s * 0.15, -s * 0.25, s * 0.18, 0, Math.PI * 2);
    c.arc(s * 0.2, -s * 0.1, s * 0.18, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#7DBA4C";
    c.beginPath();
    c.arc(0, s * 0.25, s * 0.2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#6B4A2A";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-s * 0.35, s * 0.6);
    c.lineTo(-s * 0.35, s * 1.0);
    c.moveTo(s * 0.35, s * 0.6);
    c.lineTo(s * 0.35, s * 1.0);
    c.stroke();
  } else {
    // puddle
    c.fillStyle = "rgba(91,140,190,0.75)";
    c.beginPath();
    c.ellipse(0, 0, s * 0.62, s * 0.4, 0.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.5)";
    c.beginPath();
    c.ellipse(-s * 0.15, -s * 0.08, s * 0.2, s * 0.07, 0.2, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

export function office(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, side: number, label: string, name: string, done: boolean): void {
  c.save();
  c.fillStyle = done ? "#C9D8C5" : "#E9DCC0";
  c.strokeStyle = INK;
  c.lineWidth = 2;
  rr(c, x, y - h / 2, w, h, 8);
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(29,36,64,0.18)";
  for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) c.fillRect(x + 8 + k * (w / 2 - 6), y - h / 2 + 10 + r * 18, w / 2 - 16, 10);
  // sign
  const sx = side === 0 ? x + w - 6 : x + 6;
  c.fillStyle = done ? "#2E7D5B" : CODE_COLORS[label[0]] || INK;
  const sw = 64;
  rr(c, side === 0 ? sx : sx - sw, y - 18, sw, 36, 8);
  c.fill();
  c.fillStyle = "#fff";
  c.font = `800 18px "Baloo 2", sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(done ? "✓" : `${label[0]}·${label.slice(1)}`, side === 0 ? sx + sw / 2 : sx - sw / 2, y + 1);
  c.fillStyle = INK;
  c.font = `600 11px "Hind", sans-serif`;
  c.fillText(name.length > 16 ? name.slice(0, 15) + "…" : name, x + w / 2, y + h / 2 - 9);
  c.restore();
}
