export const config = {
  runtime: 'edge',
};

export default async function handler(request) {
  const url = new URL(request.url);

  // Vercel rewrite 后，原始路径会放在 x-vercel-forwarded-path 头中
  const originalPath = request.headers.get('x-vercel-forwarded-path') || url.pathname;

  // 例如：https://xxx.vercel.app/https://api.example.com/v1
  // 提取出：https://api.example.com/v1
  const targetUrl = originalPath.replace('/api/proxy', '').slice(1) + url.search;

  if (!targetUrl) {
    return new Response(
      'Usage: https://your-app.vercel.app/api/proxy/https://target-url.com',
      { status: 400 }
    );
  }

  const newRequestHeaders = new Headers(request.headers);
  newRequestHeaders.delete('cf-ipcountry');
  newRequestHeaders.delete('cf-connecting-ip');
  newRequestHeaders.delete('X-Real-IP');
  newRequestHeaders.delete('X-Forwarded-For');
  newRequestHeaders.delete('Cf-Ew-Via');
  newRequestHeaders.delete('Cf-Ray');
  newRequestHeaders.delete('Cf-Visitor');
  newRequestHeaders.delete('Cf-Worker');
  newRequestHeaders.delete('x-vercel-forwarded-for');
  newRequestHeaders.delete('x-real-ip');
  newRequestHeaders.delete('x-vercel-id');
  newRequestHeaders.delete('x-forwarded-host');
  newRequestHeaders.delete('x-forwarded-proto');

  const modifiedRequest = new Request(targetUrl, {
    method: request.method,
    headers: newRequestHeaders,
    body:
      request.method !== 'GET' && request.method !== 'HEAD'
        ? await request.blob()
        : null,
    redirect: 'follow',
  });

  try {
    const response = await fetch(modifiedRequest);

    const newHeaders = new Headers(response.headers);
    newHeaders.set('Access-Control-Allow-Origin', '*');
    newHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    newHeaders.set('Access-Control-Allow-Headers', '*');
    newHeaders.set('Access-Control-Expose-Headers', '*');

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: newHeaders });
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  } catch (err) {
    return new Response(`Fetch Error: ${err.message}`, { status: 500 });
  }
}
