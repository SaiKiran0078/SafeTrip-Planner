// Applies the saved motion choice before first paint (a file, so the page can use a strict Content-Security-Policy).
try {
  var look = localStorage.getItem("safetrip_look");
  if (look) document.documentElement.dataset.palette = look;
  var motion = localStorage.getItem("safetrip_motion");
  if (motion) document.documentElement.dataset.motion = motion;
  // Theme and colour choices from earlier versions no longer apply.
  localStorage.removeItem("safetrip_theme");
  localStorage.removeItem("safetrip_palette");
} catch (e) {}
