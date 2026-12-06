import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
mkdirSync('generated',{recursive:true});
// PDFKit's browser build embeds fonts/profile data; give its virtual file registry a stable key.
const pdf=readFileSync('node_modules/pdfkit/js/pdfkit.browser.mjs','utf8').replace("new URL('./data/sRGB_IEC61966_2_1.icc', import.meta.url).href", "'crypbridge-embedded-srgb'");
writeFileSync('generated/pdfkit-worker.mjs',pdf);
const schema=readFileSync('prisma/schema.prisma','utf8').replace('provider = "prisma-client-js"','provider = "prisma-client-js"\n engineType = "client"\n output = "../generated/cloudflare"');
writeFileSync('prisma/cloudflare.prisma',schema);
const r=spawnSync('npx',['prisma','generate','--schema','prisma/cloudflare.prisma'],{stdio:'inherit',env:process.env});process.exit(r.status??1);
