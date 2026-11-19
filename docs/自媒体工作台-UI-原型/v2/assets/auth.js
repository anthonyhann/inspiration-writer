(function () {
  var ok = false;
  if (!ok) { try { if (localStorage.getItem("iw.session")) ok = true; } catch (e) {} }
  if (!ok) { try { if (sessionStorage.getItem("iw.session")) ok = true; } catch (e) {} }
  if (!ok && (window.name || "").indexOf("iw:session:") === 0) ok = true;
  if (!ok) {
    try {
      var m = document.cookie.match(/(?:^|; )iw_session=([^;]*)/);
      if (m && decodeURIComponent(m[1])) ok = true;
    } catch (e) {}
  }
  if (ok) return;
  var here = (location.pathname.split("/").pop() || "index.html") + location.search;
  location.replace("login.html?next=" + encodeURIComponent(here));
})();
