// Lances da Home do 2–0: dez animações em pixel art, no estilo dos vídeos do
// blog. A cada visita à Home, uma delas é sorteada e passa no quadro que abre
// a página (o elemento #intro-2-0 do index.qmd), acima dos últimos posts.
// Nove terminam com o placar em 2-0; na décima, o VAR anula um gol e o placar
// volta de 2-1 para 2-0. Todos fecham do mesmo jeito: o quadro vira uma versão
// retangular do logo do site e encolhe para a metade. O lance passa uma vez só,
// ao entrar na página; o logo que fica não é clicável.
// As imagens desta pasta são geradas pelo mesmo motor dos vídeos.
(function () {
  var root = document.documentElement;
  var base = window.__twoNilIntroBase;
  var EN = (root.lang || "").toLowerCase().indexOf("en") === 0;
  var W = 480, H = 270;
  var MAXW = 960;   // largura máxima do quadro (o dobro do desenho)
  var INK = "#282838", SHADOW = "#489040", GOLD = "#f8c838";
  var BRAND = "#1b7a3d"; // o verde do logo
  var LOGO = 1.2;        // duração da passagem do lance para o logo
  var host = document.getElementById("intro-2-0");
  if (!host || !base) return;

  function clamp(p) { return Math.max(0, Math.min(1, p)); }
  function ease(p) { p = clamp(p); return p * p * (3 - 2 * p); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function seg(a, b) { return clamp((t - a) / (b - a)); }

  var img = {}, ctx, t = 0, list = [];

  // ------------------------------------------------------------ desenho
  // Folha de sprites: uma linha por uniforme, uma coluna por pose.
  var KIT = { blue: 0, red: 1, gk: 2, bgk: 3, ref: 4 };
  var POSE = { b: 0, f: 2, j: 4 }; // costas, frente, comemorando

  // Jogador com os pés em (x, y). o.walk alterna os passos, o.z é a altura do
  // pulo e o.ang deita o jogador (goleiro se atirando).
  function pl(kit, pose, x, y, o) {
    o = o || {};
    list.push({ y: y, f: function () {
      var col = POSE[pose] + (pose !== "j" && o.walk && Math.floor(t * 8) % 2 ? 1 : 0);
      var px = Math.round(x), py = Math.round(y);
      ctx.fillStyle = SHADOW;
      ctx.fillRect(px - 6, py - 2, 12, 3);
      if (o.ang) {
        ctx.save();
        ctx.translate(px, py - 8);
        ctx.rotate(o.ang);
        ctx.drawImage(img.sprites, col * 16, KIT[kit] * 18, 16, 18, -8, -9, 16, 18);
        ctx.restore();
      } else {
        ctx.drawImage(img.sprites, col * 16, KIT[kit] * 18, 16, 18, px - 8, py - 17 - Math.round(o.z || 0), 16, 18);
      }
    } });
  }

  // Jogador parado até t0 e comemorando aos pulos depois.
  function fan(kit, pose, x, y, t0, phase, o) {
    if (t < t0) return pl(kit, pose, x, y, o);
    var p = ((t - t0) * 1.7 + (phase || 0)) % 1, z = 14 * 4 * p * (1 - p);
    pl(kit, z > 3 ? "j" : pose, x, y, { z: z });
  }

  // Pulo único entre a e b (barreira, cabeceio).
  function hop(a, b, height) {
    var p = seg(a, b);
    return height * 4 * p * (1 - p);
  }

  function ball(b) {
    list.push({ y: b.y + 0.5, f: function () {
      var x = Math.round(b.x), y = Math.round(b.y + (b.done ? 2 : 0)), z = Math.round(b.z || 0);
      if (!b.done) { ctx.fillStyle = SHADOW; ctx.fillRect(x - 2, y + 1, 4, 2); }
      if (z > 26) ctx.drawImage(img.sprites, 86, 0, 9, 9, x - 4, y - 4 - z, 9, 9); // bola alta: maior
      else ctx.drawImage(img.sprites, 80, 0, 5, 5, x - 2, y - 2 - z, 5, 5);
    } });
  }

  // Posição ao longo de pontos [instante, x, y]; mv diz se está andando.
  function path(pts) {
    if (t <= pts[0][0]) return { x: pts[0][1], y: pts[0][2], mv: false };
    for (var i = 1; i < pts.length; i++) {
      if (t < pts[i][0]) {
        var a = pts[i - 1], b = pts[i], p = (t - a[0]) / (b[0] - a[0]);
        return { x: lerp(a[1], b[1], p), y: lerp(a[2], b[2], p), mv: a[1] !== b[1] || a[2] !== b[2] };
      }
    }
    var l = pts[pts.length - 1];
    return { x: l[1], y: l[2], mv: false };
  }

  // Bola: trechos [início, fim, x0, y0, x1, y1, altura]. Antes do primeiro
  // trecho fica em `before` (nos pés de alguém); depois do último, na rede.
  function flight(segs, before) {
    if (t < segs[0][0]) return before || { x: segs[0][2], y: segs[0][3], z: 0 };
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (t < s[1]) {
        var p = (t - s[0]) / (s[1] - s[0]);
        return { x: lerp(s[2], s[4], p), y: lerp(s[3], s[5], p), z: s[6] * 4 * p * (1 - p) };
      }
      if (i + 1 < segs.length && t < segs[i + 1][0]) return { x: s[4], y: s[5], z: 0 };
    }
    var l = segs[segs.length - 1];
    return { x: l[4], y: l[5], z: 0, done: true };
  }

  function atFeet(p, dx) { return { x: p.x + (dx || 8), y: p.y - 3 - (p.mv && Math.floor(t * 8) % 2 ? 2 : 0), z: 0 }; }

  // Goleiro que se atira entre a e b, de x0 para x1.
  function keeper(kit, x0, x1, a, b, y) {
    var d = ease(seg(a, b));
    pl(kit, "f", lerp(x0, x1, d), y || 55, { ang: d * (x1 > x0 ? 0.95 : -0.95) });
  }

  // ------------------------------------------------------------ cenas
  // Lance que termina em gol do azul no instante tg: 1-0 vira 2-0.
  function goal(bg, tg, draw, txt, ty) {
    return { bg: bg, shake: tg, end: tg + 2.1, hud: [[0, "10"], [tg + 0.3, "20"]], text: [[tg, tg + 1.6, txt || "gol", ty || 168]], draw: draw };
  }

  var SCENES = [
    // 1. Jogada individual: corta o zagueiro e chuta no canto.
    goal("pitch", 1.85, function () {
      var a = path([[0.35, 232, 232], [0.65, 232, 205], [1.25, 256, 160], [1.45, 256, 150]]);
      var d = path([[0.6, 226, 118], [1.4, 240, 124]]);
      keeper("gk", 240 + 6 * seg(0.35, 1.45), 266, 1.5, 1.8);
      pl("red", "f", d.x, d.y, { walk: d.mv });
      ball(flight([[1.45, 1.85, 264, 147, 220, 38, 10]], atFeet(a)));
      fan("blue", "b", a.x, a.y, 1.85, 0, { walk: a.mv });
    }),

    // 2. Falta: por cima da barreira, no ângulo.
    goal("pitch", 1.9, function () {
      var k = path([[0.5, 212, 184], [1.1, 220, 168]]);
      var z = hop(1.2, 1.7, 7);
      [228, 240, 252].forEach(function (x) { pl("red", "f", x, 114, { z: z }); });
      keeper("gk", 244, 256, 1.6, 1.9);
      ball(flight([[1.15, 1.9, 226, 160, 263, 38, 24]]));
      fan("blue", "b", k.x, k.y, 1.9, 0, { walk: k.mv });
      fan("blue", "b", 286, 150, 1.9, 0.4);
    }),

    // 3. Escanteio: cruzamento e gol de cabeça.
    goal("pitch-corner", 2.0, function () {
      var h = path([[0.9, 224, 124], [1.5, 198, 92]]);
      keeper("gk", 172, 188, 1.65, 1.95);
      pl("red", "f", 180, 94, { z: hop(1.45, 1.8, 5) });
      pl("red", "f", 214, 88, { z: hop(1.5, 1.85, 5) });
      ball(flight([[0.8, 1.6, 346, 46, 197, 76, 30], [1.6, 2.0, 197, 76, 156, 38, 4]]));
      fan("blue", "b", h.x, h.y, 2.0, 0, { walk: h.mv, z: hop(1.4, 1.8, 9) });
      fan("blue", "b", 238, 112, 2.0, 0.3);
      fan("blue", "b", 354, 58, 2.0, 0.6);
    }, "gol"),

    // 4. Gol contra: o zagueiro desvia o cruzamento para a própria rede.
    goal("pitch", 1.8, function () {
      var w = path([[0.3, 318, 150], [0.9, 304, 100]]);
      var d = path([[0.5, 236, 112], [1.5, 238, 70]]);
      var s = path([[0.5, 264, 126], [1.5, 258, 86]]);
      keeper("gk", 252, 240, 1.55, 1.8);
      pl("red", "b", d.x, d.y, { walk: d.mv });
      ball(flight([[0.95, 1.5, 297, 97, 238, 64, 6], [1.5, 1.8, 238, 62, 226, 38, 3]], atFeet(w, -8)));
      fan("blue", "b", w.x, w.y, 1.8, 0, { walk: w.mv });
      fan("blue", "b", s.x, s.y, 1.8, 0.4, { walk: s.mv });
    }, "contra"),

    // 5. Do meio-campo: o goleiro está adiantado e a bola encobre.
    goal("pitch-mid", 2.3, function () {
      var k = path([[0.5, 234, 216], [0.95, 240, 205]]);
      var g = path([[1.25, 240, 104], [2.2, 240, 58]]);
      pl("gk", g.mv ? "b" : "f", g.x, g.y, { walk: g.mv });
      pl("red", "f", 208, 150);
      pl("red", "f", 272, 138);
      ball(flight([[1.0, 2.3, 247, 200, 240, 39, 62]]));
      fan("blue", "b", k.x, k.y, 2.3, 0, { walk: k.mv });
    }, "gol", 76),

    // 6. VAR: o vermelho marca, o juiz vai ao monitor e anula por impedimento.
    {
      bg: "pitch", shake: 1.45, end: 7.4,
      hud: [[0, "20"], [1.75, "21"], [5.6, "20"]],
      text: [[2.45, 3.35, "var", 176], [5.25, 6.9, "imp", 174], [5.6, 6.9, "anulado", 195]],
      draw: function () {
        var r = path([[1.9, 196, 214], [2.4, 196, 166], [2.7, 196, 166], [3.3, 150, 152], [5.0, 150, 152], [5.3, 172, 158]]);
        var red = function (x, y, ph) {
          if (t < 1.45 || t >= 5.3) pl("red", t < 1.45 ? "b" : "f", x, y);
          else fan("red", "b", x, y, 1.45, ph);
        };
        keeper("bgk", 240, 258, 1.15, 1.4);
        fan("blue", "f", 222, 112, 5.6, 0);
        fan("blue", "f", 270, 114, 5.6, 0.5);
        red(252, 96, 0);
        red(204, 164, 0.4);
        ball(flight([[0.45, 0.9, 210, 159, 258, 93, 3], [1.1, 1.45, 256, 88, 224, 38, 6]]));
        // monitor do VAR na beira do campo
        list.push({ y: 150, f: function () {
          ctx.fillStyle = INK;
          ctx.fillRect(127, 132, 16, 12);
          ctx.fillRect(134, 144, 2, 8);
          ctx.fillRect(130, 151, 10, 2);
          ctx.fillStyle = t > 3.3 && t < 5.0 && Math.floor(t * 6) % 2 ? GOLD : "#88c8f0";
          ctx.fillRect(129, 134, 12, 8);
        } });
        if (t > 1.9) pl("ref", r.mv && t > 2.7 && t < 3.3 ? "b" : "f", r.x, r.y, { walk: r.mv });
      },
      over: function () {
        if (t < 3.4 || t >= 5.0) return;
        var x = 178, y = Math.round(lerp(-90, 50, ease(seg(3.4, 3.65))));
        ctx.drawImage(img["var-screen"], x, y);
        // linha de impedimento na altura do último zagueiro
        if (t > 4.0 && Math.floor(t * 5) % 2 === 0) {
          ctx.fillStyle = GOLD;
          for (var i = 8; i < 116; i += 6) ctx.fillRect(x + i, y + 55, 4, 1);
        }
      }
    },

    // 7. Pênalti: goleiro para um lado, bola para o outro.
    goal("pitch", 1.5, function () {
      var k = path([[0.5, 240, 142], [1.1, 238, 114]]);
      keeper("gk", 240, 220, 1.1, 1.4);
      // os outros jogadores esperam fora da área e da meia-lua
      [[286, 148], [208, 152], [166, 146], [330, 150], [124, 108]].forEach(function (p) { pl("red", "b", p[0], p[1]); });
      ball(flight([[1.15, 1.5, 240, 104, 261, 39, 3]]));
      fan("blue", "b", k.x, k.y, 1.5, 0, { walk: k.mv });
      [[194, 148], [270, 153], [310, 146], [146, 150], [356, 104]].forEach(function (p, i) { fan("blue", "b", p[0], p[1], 1.5, 0.2 + i * 0.17); });
    }),

    // 8. Tabela: passa, recebe na frente e finaliza.
    goal("pitch", 1.95, function () {
      var a = path([[0.3, 214, 198], [0.7, 216, 168], [1.5, 230, 104]]);
      var d = path([[0.5, 224, 138], [1.2, 240, 134]]);
      keeper("gk", 240, 224, 1.65, 1.9);
      pl("red", "f", d.x, d.y, { walk: d.mv });
      ball(flight([[0.7, 1.0, 224, 165, 262, 134, 0], [1.1, 1.5, 262, 134, 238, 101, 0], [1.6, 1.95, 238, 101, 260, 38, 6]], atFeet(a)));
      fan("blue", "b", a.x, a.y, 1.95, 0, { walk: a.mv });
      fan("blue", "b", 268, 138, 1.95, 0.4);
    }),

    // 9. Rebote: o goleiro defende o primeiro chute e a sobra entra.
    goal("pitch", 1.95, function () {
      var b = path([[0.9, 292, 128], [1.5, 266, 98]]);
      keeper("gk", 240, 230, 0.8, 1.05);
      pl("red", "f", 250, 120);
      ball(flight([[0.7, 1.05, 233, 132, 232, 56, 5], [1.05, 1.5, 232, 56, 262, 92, 12], [1.6, 1.95, 262, 90, 256, 38, 4]]));
      fan("blue", "b", 225, 136, 1.95, 0.4);
      fan("blue", "b", b.x, b.y, 1.95, 0, { walk: b.mv });
    }),

    // 10. Cobertura: o goleiro sai e leva um toque por cima.
    goal("pitch", 2.0, function () {
      var a = path([[0.3, 240, 208], [1.15, 240, 136]]);
      var g = path([[0.5, 240, 56], [1.2, 240, 98]]);
      var d = path([[0.3, 204, 204], [1.2, 214, 152]]);
      pl("gk", "f", g.x, g.y, { walk: g.mv });
      pl("red", "b", d.x, d.y, { walk: d.mv });
      ball(flight([[1.2, 1.85, 246, 132, 240, 47, 30], [1.85, 2.0, 240, 47, 240, 38, 3]], atFeet(a)));
      fan("blue", "b", a.x, a.y, 2.0, 0, { walk: a.mv });
    })
  ];

  // Fim em logo, em todos os lances: o último texto ("GOL!", "GOL ANULADO")
  // pisca por 1 segundo e o quadro vira uma versão retangular do logo do
  // site; quando a passagem acaba, o quadro encolhe para a metade (ver still
  // e layout).
  SCENES.forEach(function (s) {
    var l0 = s.text[s.text.length - 1][0] + 1.0;
    s.text.forEach(function (x) { x[1] = Math.min(x[1], l0); });
    s.logo = l0;
    s.end = l0 + LOGO + 0.5;
  });

  // Sorteio: nunca repete o lance da última visita.
  // ?intro=7 no endereço escolhe o lance, para testes.
  var sc = null, current = 0;
  function choose(forced) {
    var pick = parseInt(forced, 10);
    if (!(pick >= 1 && pick <= SCENES.length)) {
      var last = current;
      if (!last) {
        try { last = parseInt(window.localStorage.getItem("twonil-intro-last"), 10) || 0; } catch (e) {}
      }
      do { pick = 1 + Math.floor(Math.random() * SCENES.length); } while (pick === last);
    }
    try { window.localStorage.setItem("twonil-intro-last", String(pick)); } catch (e) {}
    return pick;
  }

  // ------------------------------------------------------------ quadro
  function draw(time) {
    t = time;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    // a tela treme quando a bola entra
    if (t > sc.shake && t < sc.shake + 0.3) ctx.translate(Math.floor(t * 30) % 2 ? 2 : -2, 0);
    ctx.drawImage(img[sc.bg], 0, 0);

    list = [];
    sc.draw();
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (e) { e.f(); });
    if (sc.over) sc.over();

    // textos: caem do alto e piscam no começo
    sc.text.forEach(function (x) {
      if (t < x[0] || t >= x[1]) return;
      var im = img["txt-" + x[2]];
      if (t > x[0] + 0.9 || Math.floor((t - x[0]) * 12) % 2 === 0) {
        ctx.drawImage(im, Math.round(W / 2 - im.width / 2), Math.round(lerp(-44, x[3], ease((t - x[0]) / 0.25))));
      }
    });

    // Passagem para o logo, em três tempos: o verde da marca varre o campo
    // em faixas, o "2-0" sai do placar e cresce até o centro, e a moldura
    // branca aparece piscando. O quadro final é o logo retangular.
    var l0 = sc.logo;
    if (t > l0) {
      var lw = Math.ceil(W * seg(l0, l0 + 0.45));
      ctx.fillStyle = BRAND;
      for (var b = 0; b < 9; b++) ctx.fillRect(b % 2 ? W - lw : 0, b * 30, lw, 30);
    }

    // placar: pisca quando muda
    var hud = sc.hud[0];
    sc.hud.forEach(function (h) { if (t >= h[0]) hud = h; });
    var flash = hud !== sc.hud[0] && t < hud[0] + 0.7 && Math.floor((t - hud[0]) * 10) % 2 === 0;
    var swap = seg(l0 + 0.3, l0 + 0.55); // o placar some e fica só o "2-0" branco
    ctx.globalAlpha = 1 - swap;
    ctx.drawImage(img["hud-" + hud[1] + (flash ? "f" : "")], 156, 220);
    ctx.globalAlpha = 1;

    if (swap > 0) {
      var lg = img["logo-20"], grow = ease(seg(l0 + 0.5, l0 + 0.95));
      var k = 1 + Math.round(3 * grow); // escalas inteiras, para o pixel não borrar
      var cy = lerp(240, H / 2, grow);
      ctx.globalAlpha = swap;
      ctx.drawImage(lg, Math.round(W / 2 - lg.width * k / 2), Math.round(cy - lg.height * k / 2), lg.width * k, lg.height * k);
      ctx.globalAlpha = 1;
      // moldura: acompanha a parte visível do quadro em telas estreitas
      var tb = l0 + 0.9;
      if (t > tb && (t > tb + 0.25 || Math.floor((t - tb) * 16) % 2 === 0)) {
        var bx = Math.round((W - viewW) / 2) + 8;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(bx, 8, W - 2 * bx, 3);
        ctx.fillRect(bx, H - 11, W - 2 * bx, 3);
        ctx.fillRect(bx, 8, 3, H - 16);
        ctx.fillRect(W - bx - 3, 8, 3, H - 16);
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // abertura em fade, como nas transições dos vídeos
    if (t < 0.3) {
      ctx.globalAlpha = 1 - t / 0.3;
      ctx.fillStyle = INK;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  var frame = document.createElement("div");
  frame.className = "intro-frame";
  frame.setAttribute("role", "img");
  frame.setAttribute("aria-label", EN ? "Pixel art animation of a goal that ends in the 2–0 logo" : "Animação em pixel art de um gol, que termina no logo 2–0");
  var canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  frame.appendChild(canvas);
  ctx = canvas.getContext("2d");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var raf = 0, start = 0, mounted = false, loading = false;
  var viewW = W; // largura do desenho que aparece no quadro

  // O quadro ocupa a largura da coluna, até o dobro do desenho, em passos de
  // meio pixel para o pixel art não borrar. Em telas estreitas, as laterais do
  // campo são cortadas em vez de o quadro encolher: os lances acontecem na
  // faixa central.
  // shrink é 0.5 quando o lance já virou logo: o quadro encolhe para a metade
  // (a transição de tamanho está no styles.scss).
  var shrink = 1;
  function layout() {
    var cw = Math.min(host.clientWidth, MAXW + 8) - 8; // 8 = bordas do quadro
    var s = Math.max(1, Math.floor(cw / W * 2) / 2);
    canvas.style.width = W * s * shrink + "px";
    canvas.style.height = H * s * shrink + "px";
    frame.style.width = Math.floor(Math.min(W * s, cw) * shrink) + "px";
    frame.style.height = Math.floor(H * s * shrink) + "px";
    viewW = Math.min(W, cw / s);
  }
  function resize() {
    layout();
    if (sc && !raf) draw(sc.end - 0.5);
  }

  // Quadro parado: o logo, no fim do lance.
  function still() {
    draw(sc.end - 0.5);
    if (shrink !== 0.5) { shrink = 0.5; layout(); }
  }

  function tick(now) {
    if (!start) start = now;
    var time = (now - start) / 1000;
    if (time >= sc.end - 0.5) { raf = 0; return still(); }
    draw(time);
    raf = requestAnimationFrame(tick);
  }

  // Carrega as imagens do lance e o roda, uma vez. Para quem pede menos
  // movimento, aparece direto o quadro parado (o logo).
  function play(forced, animate) {
    if (loading) return;
    var pick = choose(forced), next = SCENES[pick - 1];
    var files = { sprites: "sprites", "var-screen": "var-screen", "logo-20": "logo-20" };
    files[next.bg] = next.bg;
    next.hud.forEach(function (h) { files["hud-" + h[1]] = "hud-" + h[1]; files["hud-" + h[1] + "f"] = "hud-" + h[1] + "f"; });
    next.text.forEach(function (x) { files["txt-" + x[2]] = "txt-" + x[2] + (EN ? "-en" : "-pt"); });
    var keys = Object.keys(files).filter(function (k) { return !img[k]; });
    var pending = keys.length;
    function go() {
      loading = false;
      cancelAnimationFrame(raf);
      sc = next;
      current = pick;
      window.__twoNilIntroEnd = sc.end;
      if (!mounted) {
        mounted = true;
        host.appendChild(frame);
        host.style.minHeight = "0";
        layout();
        window.addEventListener("resize", resize);
      }
      start = 0;
      if (shrink !== 1) { shrink = 1; layout(); }
      if (animate) raf = requestAnimationFrame(tick); else still();
    }
    if (!pending) return go();
    loading = true;
    var loaded = {};
    keys.forEach(function (k) {
      var im = new Image();
      im.onload = function () {
        loaded[k] = im;
        if (--pending === 0) { keys.forEach(function (j) { img[j] = loaded[j]; }); go(); }
      };
      // se uma imagem falhar, fica o que já estava na tela (ou nada)
      im.onerror = function () { loading = false; };
      im.src = base + files[k] + ".png";
    });
  }

  var force = /[?&]intro=(\d+)/.exec(window.location.search);
  play(force ? force[1] : null, !reduce);

  // para conferência por quadros estáticos
  window.__twoNilIntroDraw = function (time) { cancelAnimationFrame(raf); draw(time); };
})();
