<template>
  <FullScreenToggler class="width-all">
    <p v-if="compiledFileItem.error">{{compiledFileItem.error}}</p>
    <div 
      v-else 
      :id="videoId" 
      class="videw-container width-all content" 
      ref="elContainer"
      @contextmenu.prevent
      @dragstart.prevent
      @selectstart.prevent
    >
      <video 
        class=" width-all content" 
        ref="elVideo" 
        controls
        @contextmenu.prevent
        @dragstart.prevent
        controlsList="nodownload nofullscreen"
      ></video>
    </div>
  </FullScreenToggler>
</template>

<script>
import Hls from 'hls.js';
import { elementService } from '../../common/services/element.service';
import { fixFileSrcToThumbnail } from '../../common/services/file.service';
import { Utils } from '../../common/services/util.service';
import FullScreenToggler from '../../common/cmps/FullScreenToggler.vue';
import config from '@/config';

const mediaSessionService = window.mediaSessionModule;
const {VideoTagWatermarkService} = window.VideoTagWatermarkModule;

export default {
  name: 'VideoTag',
  components: { FullScreenToggler },
  props: {
    src: String,
    format: String,
    fileItem: Object,
    compiledFileItem: Object,
    // type: String
  },
  data() {
    return {
      videoId: Utils.getRandomId(''),
      // watermarkInterval: null,
      SessionService: null,
      WatermarkService: null,
      keyboardHandler: null,
    }
  },
  watch: {
    src() {
      this.destroy();
      this.init();
    }
  },
  mounted() {
    this.init();
    this.preventSaveActions();
  },
  destroyed() {
    this.destroy();
    this.removeSavePrevention();
  },
  computed: {
    organization() {
      return this.$store.getters['organization/selectedItem'];
    },
    loggedUser() {
      return this.$store.getters['auth/loggedUser'];
    },
    useWterMark() {
      return this.organization.useVideoWaterMark;
    },
    watermarkMsg() {
      // return `${this.organization.name} - ${this.loggedUser.firstName} ${this.loggedUser.lastName} | ${this.loggedUser.email} | ${this.loggedUser.mobile}`
      return `${this.loggedUser.firstName} ${this.loggedUser.lastName} | ${this.loggedUser.email} | ${this.loggedUser.mobile}`
    },
    logoUrl() {
      return fixFileSrcToThumbnail(this.organization.logo);
    },

    logSessions() {
      return this.organization.restrictVideos;
    }
  },
  methods: {
    init() {
      const { elVideo } = this.$refs;
      if (!elVideo) return;

      this.initWatchSession();
      if (this.useWterMark) {
        this.WatermarkService = new VideoTagWatermarkService(this.$refs.elVideo, this.$refs.elContainer, this.loggedUser.email || this.watermarkMsg.split('|').join('</p><p>'));
      }

      const isHls = (this.format === 'm3u8') || this.src?.split('?')[0]?.endsWith('.m3u8');
      if (!isHls) {
        elVideo.src = this.src;
        return;
      }

      const hls = new Hls();
      hls.loadSource(this.src);
      hls.attachMedia(elVideo);
      elVideo.controlsList = "nodownload nofullscreen"
      this.hls = hls;
    },
    destroy() {
      this.hls?.destroy();
      this.SessionService?.destroy();
      this.WatermarkService?.destroy();
    },


    async initWatchSession() {
      if (!this.logSessions) return;
      
      this.SessionService = new mediaSessionService.MediaPlaySession(this.organization, this.loggedUser, this.fileItem, this.$refs.elVideo, config.baseApiUrl);
    },
    
    preventSaveActions() {
      // Prevent keyboard shortcuts (Ctrl+S, Ctrl+Shift+S, etc.)
      this.keyboardHandler = (e) => {
        if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
          e.preventDefault();
          return false;
        }
        // Prevent F12 (Developer Tools) and other inspection shortcuts
        if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && (e.shiftKey && e.key === 'I'))) {
          e.preventDefault();
          return false;
        }
      };
      document.addEventListener('keydown', this.keyboardHandler);
      
      // Prevent text selection on video container
      const { elContainer, elVideo } = this.$refs;
      if (elContainer) {
        elContainer.style.userSelect = 'none';
        elContainer.style.webkitUserSelect = 'none';
      }
      if (elVideo) {
        elVideo.style.userSelect = 'none';
        elVideo.style.webkitUserSelect = 'none';
      }
    },
    
    removeSavePrevention() {
      if (this.keyboardHandler) {
        document.removeEventListener('keydown', this.keyboardHandler);
        this.keyboardHandler = null;
      }
    },
    
  },
}


</script>

<style lang="scss">
@import '@/assets/styles/global/index';
.videw-container {
  position: relative;
  overflow: hidden;
  video::-internal-media-controls-download-button {
    display: none !important;
  }
  video::-webkit-media-controls-enclosure {
    overflow: hidden !important;
  }


  video {
    height: auto;
    object-fit: contain;
    width: 100%;
    height: 100%;
  }
  video::-webkit-media-controls-fullscreen-button {
    display: none
  }
}
</style>