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
  chainWebpack: config => {
    // Configure preloading more precisely to avoid warnings
    if (config.plugins.has('preload')) {
      config.plugin('preload').tap(options => {
        options[0] = {
          rel: 'preload',
          include: 'initial',
          fileBlacklist: [/\.map$/, /hot-update\.js$/, /runtime\..*\.js$/]
        }
        return options
      })
    }
    
    if (config.plugins.has('prefetch')) {
      config.plugin('prefetch').tap(options => {
        options[0].fileBlacklist = options[0].fileBlacklist || []
        options[0].fileBlacklist.push(/\.map$/, /hot-update\.js$/)
        return options
      })
    }
  },
  configureWebpack: {
    output: {
      filename: 'js/[name].[hash:8].js',
      chunkFilename: 'js/[name].[hash:8].js'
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
      filename: 'css/[name].[hash:8].css',
      chunkFilename: 'css/[name].[hash:8].css'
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