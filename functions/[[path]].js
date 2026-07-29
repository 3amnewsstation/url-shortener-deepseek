export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  // Remove leading/trailing slashes
  let path = url.pathname.replace(/^\/+|\/+$/g, '');

  // Let static assets pass through
  const staticPaths = ['', 'index.html', 'favicon.ico', 'robots.txt', 'sitemap.xml'];
  if (staticPaths.includes(path) || path.includes('.')) {
    return context.next();
  }

  const supabaseUrl = env.SUPABASE_URL;
  const supabaseKey = env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return new Response('Server configuration error.', { status: 500 });
  }

  try {
    // Look up the slug in Supabase
    const response = await fetch(
      `${supabaseUrl}/rest/v1/urls?slug=eq.${encodeURIComponent(path)}&select=id,original_url,clicks`,
      {
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      return Response.redirect(url.origin, 302);
    }

    const data = await response.json();

    if (!data || data.length === 0) {
      // Slug not found — redirect to homepage
      return Response.redirect(url.origin, 302);
    }

    const { id, original_url, clicks } = data[0];

    // Increment click counter asynchronously (fire-and-forget)
    context.waitUntil(
      fetch(`${supabaseUrl}/rest/v1/urls?id=eq.${id}`, {
        method: 'PATCH',
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal',
        },
        body: JSON.stringify({ clicks: (clicks || 0) + 1 }),
      }).catch(() => {
        // Silently ignore click counter errors
      })
    );

    // 301 permanent redirect
    return Response.redirect(original_url, 301);
  } catch (err) {
    return Response.redirect(url.origin, 302);
  }
}
