const fs=require('node:fs');
const esbuild=require('esbuild');
fs.mkdirSync('dist',{recursive:true});
fs.copyFileSync('index.html','dist/index.html');
esbuild.buildSync({entryPoints:['entry.js'],bundle:true,minify:true,outfile:'dist/bundle.js',platform:'browser',target:['es2022'],define:{'process.env.NODE_ENV':'"production"'}});
