(() => {
  const box = document.getElementById("capacity");
  const xjj = !!window.XJJ_ORIGIN;
  const key = location.hash.slice(6);
  let serial = 0;
  const mb = bytes => (bytes / 1e6).toLocaleString("zh-TW", {maximumFractionDigits:3}) + " MB";
  window.updateCapacity = async () => {
    const request = ++serial;
    try {
      const r = await fetch(xjj ? window.XJJ_ORIGIN + "/api/usage" :
        window.XINXIAN_CLOUD.supabaseUrl + "/functions/v1/jj-capacity", {
        method:xjj ? "GET" : "POST", headers:{[xjj ? "X-Edit-Key" : "X-JJ-Edit"]:key},
        credentials:"omit", cache:"no-store", redirect:"error", referrerPolicy:"no-referrer"
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (request !== serial) return;
      const rows = [["共用照片",data.photos,1e9],["共用資料庫",data.database,5e8]];
      if (xjj) rows.push(["本站會員清單",data.list,1700000]);
      box.replaceChildren();
      for (const [label,used,max] of rows) {
        if (!Number.isFinite(used)) throw Error();
        const line = document.createElement("div");
        const warning = used >= max * .8;
        if (warning) line.setAttribute("role","alert");
        const bar = document.createElement("progress");
        bar.max = max;
        bar.value = used;
        bar.setAttribute("aria-label",label);
        line.append((warning ? "⚠ 容量已達 80% 以上，請整理空間。 " : "") +
          label + " " + (100*used/max).toFixed(3) + "% · " + mb(used) + " / " + mb(max) +
          " · 剩餘 " + mb(Math.max(0,max-used)) + " ",bar);
        box.append(line);
      }
      if(data.pending) box.append("仍有照片待清理，重新整理後台會再試。");
    } catch {
      if(request === serial) box.textContent = "暫時無法查詢容量，請重新整理後再試。";
    }
  };
  window.compactPhoto = canvas => {
    for (;;) {
      for (const quality of [.82,.75,.68,.60,.50]) {
        const jpeg = canvas.toDataURL("image/jpeg",quality);
        if (jpeg.length <= 266666) return jpeg;
      }
      const smaller = document.createElement("canvas");
      smaller.width = Math.max(1,Math.floor(canvas.width*.8));
      smaller.height = Math.max(1,Math.floor(canvas.height*.8));
      smaller.getContext("2d").drawImage(canvas,0,0,smaller.width,smaller.height);
      canvas = smaller;
    }
  };
})();
