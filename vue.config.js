// const CompressionPlugin = require('compression-webpack-plugin');
// require('../../old proj/megaphone_backend/src/public/apps/client')
module.exports = {
  outputDir: '../backend/src/public/frontend',
  // outputDir: '../../old proj/megaphone_backend/src/better-api/public/frontend',
  pages: {
    index: {
      entry: "src/main.js",
      template: 'public/index.html',
      filename: 'index.html',
      title: "Megaphon"
    }
  },
  configureWebpack: {
    output: {
      filename: 'js/[name].[contenthash:8].js',
      chunkFilename: 'js/[name].[contenthash:8].js'
    },
    plugins: [
      // new CompressionPlugin({
      //   test: /\.js$|\.css$|\.html$/,
      //   threshold: 10240,
      //   minRatio: 0.8
      // })
    ]
  },
  css: {
    extract: {
      filename: 'css/[name].[contenthash:8].css',
      chunkFilename: 'css/[name].[contenthash:8].css'
    }
  },
  pwa: {
    workboxPluginMode: "InjectManifest",
    workboxOptions: {
      swSrc: "public/service-worker.js",
    },
  },
  // css: {
  //   loaderOptions: {
  //     sass: {
  //       additionalData: `@import "@/assets/styles/global/index.scss";`
  //     }
  //   }
  // }
}