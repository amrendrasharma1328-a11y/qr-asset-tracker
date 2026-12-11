const API_ORIGIN = 'https://qr-asset-tracker-vk4p.onrender.com';

export default async function handler(request, response) {
  const path = Array.isArray(request.query.path)
    ? request.query.path.join('/')
    : request.query.path || '';
  const query = new URLSearchParams(request.query);
  query.delete('path');
  const suffix = query.toString() ? `?${query}` : '';

  const headers = new Headers();
  const authorization = request.headers.authorization;
  const contentType = request.headers['content-type'];
  if (authorization) headers.set('Authorization', authorization);
  if (contentType) headers.set('Content-Type', contentType);

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const body = typeof request.body === 'string' ? request.body : JSON.stringify(request.body || {});
  const upstream = await fetch(`${API_ORIGIN}/api/${path}${suffix}`, {
    method: request.method,
    headers,
    ...(hasBody && { body }),
  });

  response.status(upstream.status);
  upstream.headers.forEach((value, key) => {
    if (!['content-length', 'transfer-encoding', 'connection'].includes(key.toLowerCase())) {
      response.setHeader(key, value);
    }
  });
  response.send(Buffer.from(await upstream.arrayBuffer()));
}
