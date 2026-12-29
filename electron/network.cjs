function networkURL(value) {
  if (typeof value !== 'string' || value.length > 8192) return null;
  const input = value.trim();
  if (!/^https?:\/\//i.test(input) || /[\u0000-\u0020\u007f\\]/.test(input)) return null;
  try {
    const url = new URL(input);
    if (url.username || url.password) return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

module.exports = {networkURL};
