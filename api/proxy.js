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

  // 清理 CF 注入头
  for (const name of [
    'cf-ipcountry',
    'cf-connecting-ip',
    'cf-ew-via',
    'cf-ray',
    'cf-visitor',
    'cf-worker',
  ]) {
    newRequestHeaders.delete(name);
  }

  // 清理 Vercel 注入头（x-vercel-* 全系列，如 IP、OIDC token、部署 URL 等）
  for (const name of newRequestHeaders.keys()) {
    if (name.toLowerCase().startsWith('x-vercel-')) {
      newRequestHeaders.delete(name);
    }
  }

  // 清理通用转发头与调试头
  for (const name of [
    'forwarded',
    'x-forwarded-for',
    'x-forwarded-host',
    'x-forwarded-proto',
    'x-real-ip',
    'x-middleware-subrequest',
    'x-invocation-id',
    'logs-url',
    'via',
  ]) {
    newRequestHeaders.delete(name);
  }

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
