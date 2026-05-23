/**
 * Canvas confetti burst for win celebrations.
 */
window.Confetti = (function () {
  const canvas = document.createElement("canvas");
  canvas.id = "confetti-canvas";
  canvas.className = "confetti-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  let pieces = [];
  let animId = null;

  const COLORS = ["#00f5ff", "#ff00aa", "#bf00ff", "#ffd700", "#7b61ff", "#ff6bcb"];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function burst(count = 120) {
    resize();
    const cx = canvas.width / 2;
    const cy = canvas.height * 0.4;
    for (let i = 0; i < count; i++) {
      pieces.push({
        x: cx + (Math.random() - 0.5) * 80,
        y: cy,
        w: Math.random() * 8 + 4,
        h: Math.random() * 6 + 3,
        vx: (Math.random() - 0.5) * 14,
        vy: Math.random() * -14 - 4,
        rot: Math.random() * 360,
        vr: (Math.random() - 0.5) * 12,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        alpha: 1,
        gravity: 0.35 + Math.random() * 0.15,
      });
    }
    if (!animId) loop();
  }

  function loop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces = pieces.filter((p) => p.alpha > 0.02 && p.y < canvas.height + 40);
    pieces.forEach((p) => {
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.99;
      p.rot += p.vr;
      p.alpha -= 0.008;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    if (pieces.length) {
      animId = requestAnimationFrame(loop);
    } else {
      animId = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  window.addEventListener("resize", resize);
  resize();

  return { burst };
})();
