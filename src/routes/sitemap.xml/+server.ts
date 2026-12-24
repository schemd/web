import type { RequestHandler } from './$types';
import { sitemapIndex } from '#lib/server/sitemap.ts';
export const GET: RequestHandler = ({ url }) => sitemapIndex(url.origin);
