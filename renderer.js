/// <reference path="plugin-api.d.ts" />
window.__bdgPluginRegister(function activate(api) {
  var mergeMode = true;

  var nameInput = null;
  var levelInput = null;
  var charterInput = null;
  var composerInput = null;
  var illustratorInput = null;
  var illustrationPath = "";
  var illPathLabel = null;
  var logEl = null;

  // 面板样式：优先使用宿主主题变量 --bdg-*，并带浅/深色都可用的回退值
  var CSS = [
    ".phira-wrap{display:flex;flex-direction:column;gap:10px;padding:10px 12px;font-size:12px;line-height:1.5;color:var(--bdg-text,#e6ebf2)}",
    ".phira-tip{padding:7px 10px;border-radius:7px;line-height:1.5;background:rgb(var(--bdg-accent-rgb,56 189 248)/.1);border:1px solid rgb(var(--bdg-accent-rgb,56 189 248)/.28)}",
    ".phira-check{display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none;padding:7px 9px;border-radius:7px;border:1px solid var(--bdg-border,rgba(148,163,184,.14));background:rgb(var(--bdg-neutral,148 163 184)/.06)}",
    ".phira-check input{flex:none;width:14px;height:14px;margin:0;accent-color:var(--bdg-accent,#38bdf8);cursor:pointer}",
    ".phira-hint{font-size:11px;color:var(--bdg-text-dim,#8b97a8)}",
    ".phira-sep{display:flex;align-items:center;gap:8px;margin-top:2px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--bdg-text-dim,#8b97a8)}",
    ".phira-sep::after{content:\"\";flex:1;height:1px;background:var(--bdg-border,rgba(148,163,184,.14))}",
    ".phira-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}",
    ".phira-field{display:flex;flex-direction:column;gap:4px;min-width:0}",
    ".phira-field-label{font-size:11px;color:var(--bdg-text-dim,#8b97a8)}",
    ".phira-field input{width:100%;box-sizing:border-box;padding:5px 8px;border-radius:6px;border:1px solid var(--bdg-border-strong,rgba(148,163,184,.28));background:var(--bdg-bg-sunken,#10131a);color:var(--bdg-text,#e6ebf2);font:inherit;outline:none;transition:border-color .12s,box-shadow .12s}",
    ".phira-field input:focus{border-color:var(--bdg-accent,#38bdf8);box-shadow:0 0 0 2px rgb(var(--bdg-accent-rgb,56 189 248)/.25)}",
    ".phira-field input::placeholder{color:var(--bdg-text-faint,rgba(148,163,184,.35))}",
    ".phira-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
    ".phira-btn{appearance:none;cursor:pointer;font:inherit;padding:6px 12px;border-radius:7px;border:1px solid var(--bdg-border-strong,rgba(148,163,184,.28));background:rgb(var(--bdg-neutral,148 163 184)/.1);color:var(--bdg-text,#e6ebf2);transition:background .12s,border-color .12s}",
    ".phira-btn:hover{background:rgb(var(--bdg-neutral,148 163 184)/.18)}",
    ".phira-btn:active{transform:translateY(1px)}",
    ".phira-btn-primary{border-color:var(--bdg-accent,#38bdf8);background:rgb(var(--bdg-accent-rgb,56 189 248)/.16);color:var(--bdg-accent,#38bdf8);font-weight:600}",
    ".phira-btn-primary:hover{background:rgb(var(--bdg-accent-rgb,56 189 248)/.26)}",
    ".phira-path{flex:1 1 120px;min-width:0;font-size:11px;color:var(--bdg-text-dim,#8b97a8);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".phira-log{max-height:150px;overflow:auto;margin:0;padding:8px 9px;border-radius:7px;border:1px solid var(--bdg-border,rgba(148,163,184,.14));background:var(--bdg-bg-sunken,#10131a);color:var(--bdg-text-dim,#8b97a8);font:11px/1.5 \"Cascadia Mono\",\"Consolas\",monospace;white-space:pre-wrap;word-break:break-word}",
    ".phira-log:empty{display:none}",
  ].join("\n");

  function log(msg) {
    api.log(msg);
    if (logEl) {
      logEl.textContent = msg + "\n" + logEl.textContent;
    }
  }

  function logError(err) {
    var text = err;
    if (err && err.message) text = err.message;
    log("error: " + text);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function inputField(host, labelText, value, placeholder) {
    var block = el("label", "phira-field");
    block.appendChild(el("span", "phira-field-label", labelText));
    var inp = document.createElement("input");
    inp.type = "text";
    if (value) inp.value = value;
    if (placeholder) inp.placeholder = placeholder;
    block.appendChild(inp);
    host.appendChild(block);
    return inp;
  }

  // 把 beat 浮点数转成 RPE 的 Triple 数组 [整数, 分子, 分母]（i + n/d）
  function beatToTriple(beat, maxDen) {
    var whole = Math.floor(beat + 1e-9);
    var frac = beat - whole;
    if (frac < 0) { whole -= 1; frac += 1; }
    var best = { n: 0, d: 1, err: Math.abs(frac) };
    for (var d = 1; d <= maxDen; d++) {
      var n = Math.round(frac * d);
      var err = Math.abs(frac - n / d);
      if (err < best.err) { best = { n: n, d: d, err: err }; }
      if (err < 1e-9) break;
    }
    if (best.n === best.d) { whole += 1; best = { n: 0, d: 1, err: 0 }; }
    return [whole, best.n, best.d];
  }

  function noteFromMarker(m) {
    var time = beatToTriple(m.beat, 192);
    return {
      type: 1,
      above: 1, // 音符从判定线上方落入（之前的 below 方向是反的）
      startTime: time,
      // 非 Hold 音符的 endTime 应与 startTime 相同（RPEN createNote 的默认行为）。
      // Phira 计算谱面总时长时会读取所有音符的 endTime，写 [0,0,1] 会让时长被低估。
      endTime: time.slice(),
      positionX: 0, // 音符坐标不分散，保持判定线中线
      yOffset: -10,
      alpha: 255,
      size: 1,
      speed: 1,
      isFake: 0,
      visibleTime: 1e9,
    };
  }

  // 判定线：字段顺序与 RPEN 0.14.x 的 createLine/createEvent 默认值对齐。
  // 滚动流速设为 10（speedEvents start=end=10），并按 xPos 分散判定线 X 位置。
  function judgeLine(name, notes, maxBeat, xPos) {
    var end = beatToTriple(Math.max(maxBeat, 1), 192);
    var constantEvent = function (value) {
      return {
        startTime: [0, 0, 1],
        endTime: end.slice(),
        start: value,
        end: value,
        easingType: 1,
        easingLeft: 0,
        easingRight: 1,
        bezier: 0,
        bezierPoints: [0, 0, 1, 1],
        linkgroup: 0,
      };
    };
    return {
      Name: name,
      Group: 0,
      Texture: "line.png",
      bpmfactor: 1,
      father: -1,
      rotateWithFather: true,
      isCover: 1,
      zOrder: 0,
      anchor: [0.5, 0.5],
      isGif: false,
      eventLayers: [
        {
          moveXEvents: [constantEvent(xPos)],
          moveYEvents: [constantEvent(0)],
          rotateEvents: [constantEvent(0)],
          alphaEvents: [constantEvent(255)],
          speedEvents: [constantEvent(10)],
        },
      ],
      extended: {},
      notes: notes,
      numOfNotes: notes.length,
    };
  }

  // 第 i 条判定线（共 n 条）的 X 位置，在 [-600, 600] 均匀铺开
  function trackX(n, i) {
    if (n < 2) return 0;
    return (i / (n - 1) * 2 - 1) * 600;
  }

  function maxMarkerBeat(ms) {
    var mx = 0;
    for (var i = 0; i < ms.length; i++) if (ms[i].beat > mx) mx = ms[i].beat;
    return mx;
  }

  function val(inp) { return inp ? inp.value.trim() : ""; }

  // 谱面名做基底：空格->-、剔除非法文件名字符，作为所有文件名统一前缀
  function sanitizeName(name) {
    return (String(name || "")
      .replace(/\s+/g, "-")
      .replace(/[\\/:*?"<>|]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")) || "chart";
  }
  // 展示名：保留用户输入的原始曲名（不参与文件名转义），与 RPEN 的 META.name 一致
  function displayName(s) { return String(val(nameInput) || s.name || "").trim(); }
  function chartBase(s) { return sanitizeName(displayName(s)); }

  function extOf(p) {
    var n = baseName(p);
    var i = n.lastIndexOf(".");
    return i >= 0 ? n.slice(i).toLowerCase() : "";
  }

  // BDG 的 BPM 轨：baseBpm + bpmPoints（beat>0，abs=绝对 BPM，mult=相对当前 BPM 的倍率）
  // → RPE 顶层 BPMList（只接受绝对 BPM）。同拍重复点按 BDG tempoMap 的规则保留第一个。
  function buildBpmList(s) {
    var base = Number(s.baseBpm);
    if (!Number.isFinite(base) || base <= 0) base = 120;
    var list = [{ bpm: base, startTime: [0, 0, 1] }];
    var points = (s.bpmPoints || [])
      .filter(function (p) { return p && Number.isFinite(p.beat) && p.beat > 0; })
      .slice()
      .sort(function (a, b) { return a.beat - b.beat; });
    var current = base;
    var lastBeat = 0;
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (p.beat <= lastBeat + 1e-9) continue;
      var bpm;
      if (api.project && typeof api.project.bpmAtBeat === "function") {
        // 交给宿主计算，保证 abs/mult 与 BDG 自身的时间轴完全一致。
        bpm = Number(api.project.bpmAtBeat(p.beat));
      } else {
        bpm = p.mode === "mult" ? current * Number(p.value) : Number(p.value);
      }
      if (!Number.isFinite(bpm) || bpm <= 0) continue;
      list.push({ bpm: bpm, startTime: beatToTriple(p.beat, 192) });
      current = bpm;
      lastBeat = p.beat;
    }
    return list;
  }

  function buildChart(s, audioPath) {
    var offset = Math.round(s.offsetMs || 0);
    var base = chartBase(s);
    var audioName = extOf(audioPath) ? base + extOf(audioPath) : "";
    var illName = extOf(illustrationPath) ? base + extOf(illustrationPath) : "";

    var byTime = function (a, b) { return a.beat - b.beat; };
    var judgeLines = [];

    if (mergeMode) {
      var notes = s.markers.slice().sort(byTime).map(noteFromMarker);
      judgeLines.push(judgeLine("Line", notes, maxMarkerBeat(s.markers), 0));
    } else {
      for (var i = 0; i < s.tracks.length; i++) {
        var track = s.tracks[i];
        var tm = s.markers.filter(function (m) { return m.trackId === track.id; });
        var tn = tm.slice().sort(byTime).map(noteFromMarker);
        judgeLines.push(judgeLine(track.name || "Line " + (i + 1), tn, maxMarkerBeat(tm), trackX(s.tracks.length, i)));
      }
    }

    var meta = {
      offset: offset,
      // 与 RPEN 0.14.x 新谱默认版本一致；Phira 在 >=170 时使用新的流速缓动语义。
      // BDG 目前只导出常量流速事件（start=end），因此 160→170 不会改变现有播放效果。
      RPEVersion: 170,
      name: displayName(s) || base,
      level: val(levelInput),
      charter: val(charterInput),
      composer: val(composerInput),
      song: audioName,
      illustration: illName,
      background: illName,
    };

    return {
      META: meta,
      BPMList: buildBpmList(s),
      judgeLineGroup: ["Default"],
      judgeLineList: judgeLines,
      blockAreaList: [],
    };
  }

  // RPE 标准键名（Picture/Composer/Charter/Illustration）与 RPEN 的 packageInfo 对齐，
  // 同时额外写一行 Illustrator：Phira 的 info.txt 解析器只认 Illustrator，不认 Illustration。
  // 其余工具若同时存在两行，会忽略自己不认识的键，因此可以两者兼容。
  function buildInfoTxt(s, audioPath) {
    var base = chartBase(s);
    var song = extOf(audioPath) ? base + extOf(audioPath) : "";
    var picture = extOf(illustrationPath) ? base + extOf(illustrationPath) : "";
    var lines = [
      "#",
      "Name: " + (displayName(s) || base),
      "Song: " + song,
      "Picture: " + picture,
      "Chart: chart.json",
      "Level: " + val(levelInput),
      "Composer: " + val(composerInput),
      "Charter: " + val(charterInput),
      "Illustration: " + val(illustratorInput),
    ];
    if (val(illustratorInput)) lines.push("Illustrator: " + val(illustratorInput));
    return lines.join("\n");
  }

  function baseName(p) {
    if (!p) return "";
    var parts = p.split(/[\\/]/);
    return parts[parts.length - 1] || "";
  }

  function exportChart() {
    var s = api.project.snapshot();
    if (!s.markers.length) {
      log("没有踩点(Tap)，无可导出内容");
      return;
    }
    log("开始导出 .pez  (踩点 x" + s.markers.length + ", 合并=" + mergeMode + ")");

    var audioPath = api.system.audioPath ? (api.system.audioPath() || "") : "";
    if (!audioPath) log("warning: 未取到工程音频路径(audioPath)，.pez 将不含音频");
    else log("音频路径: " + audioPath);

    if (illustrationPath) log("曲绘: " + illustrationPath);
    else log("warning: 未选择曲绘，.pez 将不含配图");

    var base = chartBase(s);
    var audioName = extOf(audioPath) ? base + extOf(audioPath) : "";
    var illName = extOf(illustrationPath) ? base + extOf(illustrationPath) : "";
    var chartName = "chart.json";
    log("文件名基底: " + base);

    var chart = buildChart(s, audioPath);
    var infoTxt = buildInfoTxt(s, audioPath);
    log("BPM 段数: " + chart.BPMList.length + "（基础 " + (s.baseBpm || 120) + "）");

    api.system
      .saveFile({
        title: "导出 Phira 谱面 (.pez)",
        defaultPath: base + ".pez",
        filters: [{ name: "Phira PEZ", extensions: ["pez"] }],
      })
      .then(function (res) {
        if (res.canceled || !res.filePath) {
          log("已取消导出");
          return;
        }
        log("已选保存路径: " + res.filePath + ", 调 main 打包...");
        return api.callMain("package", {
          outPath: res.filePath,
          json: JSON.stringify(chart, null, 2),
          infoTxt: infoTxt,
          audioPath: audioPath,
          audioName: audioName,
          illustrationPath: illustrationPath,
          illustrationName: illName,
          chartName: chartName,
        });
      })
      .then(function (result) {
        if (result === undefined) return; // canceled
        if (result && result.ok) {
          log("导出成功: " + (result.entries || []).join(", "));
        } else {
          log("导出失败: main 返回 " + JSON.stringify(result));
        }
      })
      .catch(logError);
  }

  var panel = api.ui.registerPanel({
    id: "phira-convert",
    title: { zh: "Phira 谱面转换设置", en: "Phira Converter Settings" },
    mount: function mount(host) {
      host.textContent = "";

      var style = document.createElement("style");
      style.textContent = CSS;
      host.appendChild(style);

      var s = api.project.snapshot();

      var wrap = el("div", "phira-wrap");
      host.appendChild(wrap);

      var tip = el("div", "phira-tip");
      tip.textContent = "放置 Tap 踩点后导出：每个踩点 = 一个 Tap 音符。";
      wrap.appendChild(tip);

      var row = el("label", "phira-check");
      var chk = el("input");
      chk.type = "checkbox";
      chk.checked = mergeMode;
      chk.addEventListener("change", function () {
        mergeMode = chk.checked;
        syncHint();
      });
      row.appendChild(chk);
      row.appendChild(el("span", null, "合并成单轨（一条判定线，Tap 居中 X=0）"));
      wrap.appendChild(row);

      var hint = el("div", "phira-hint");
      hint.id = "phira-hint";
      wrap.appendChild(hint);

      var sep1 = el("div", "phira-sep", "META 元信息");
      wrap.appendChild(sep1);

      var grid = el("div", "phira-grid");
      wrap.appendChild(grid);
      nameInput = inputField(grid, "曲名", s.name || "", "歌曲名");
      levelInput = inputField(grid, "难度", "", "如 15");
      charterInput = inputField(grid, "谱师", "", "谱面作者");
      composerInput = inputField(grid, "编曲", "", "艺术家");
      illustratorInput = inputField(grid, "曲绘作者", "", "画师");

      var sep2 = el("div", "phira-sep", "曲绘（配图）");
      wrap.appendChild(sep2);

      var illRow = el("div", "phira-row");
      var btnIll = el("button", "phira-btn", "选择曲绘图片…");
      btnIll.addEventListener("click", function () {
        api.system
          .pickFile({
            title: "选择曲绘图片",
            filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "bmp", "gif", "webp"] }],
          })
          .then(function (p) {
            if (!p) return;
            illustrationPath = p;
            if (illPathLabel) {
              illPathLabel.textContent = illustrationPath;
              illPathLabel.title = illustrationPath;
            }
            log("已选曲绘: " + illustrationPath);
          })
          .catch(logError);
      });
      illRow.appendChild(btnIll);
      illPathLabel = el("span", "phira-path", illustrationPath || "未选择");
      illPathLabel.title = illustrationPath || "";
      illRow.appendChild(illPathLabel);
      wrap.appendChild(illRow);

      var stat = el("div", "phira-hint");
      function refreshStat() {
        stat.textContent = "当前踩点：" + api.project.snapshot().markers.length + " 个";
      }
      refreshStat();
      var offProject = api.events.on("project", refreshStat);
      wrap.appendChild(stat);

      var btnExport = el("button", "phira-btn phira-btn-primary", "生成并导出 .pez");
      btnExport.addEventListener("click", exportChart);
      wrap.appendChild(btnExport);

      logEl = el("pre", "phira-log");
      logEl.textContent = "";
      wrap.appendChild(logEl);

      function syncHint() {
        hint.textContent = mergeMode
          ? "当前：所有轨道合并为一条判定线"
          : "当前：每条轨道对应一条判定线（Tap 仍居中）";
      }
      syncHint();

      return function unmount() {
        if (offProject) offProject();
        host.textContent = "";
        logEl = null;
      };
    },
  });

  api.ui.registerShortcut({
    id: "toggle-phira-convert",
    label: { zh: "切换 Phira 转换面板", en: "Toggle Phira converter panel" },
    combo: "Alt+P",
    run: function () { panel.toggle(); },
  });

  api.ui.registerExporter({
    label: { zh: "Phira 谱面：导出 .pez", en: "Phira chart: Export .pez" },
    run: exportChart,
  });

  api.log("Phira converter contributions registered, mergeMode=" + mergeMode);

  return function dispose() {
    api.log("Phira converter disposed");
  };
});
