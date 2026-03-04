<template>
  <FullScreenToggler class="width-all">
    <p v-if="compiledFileItem.error">{{compiledFileItem.error}}</p>
    <p v-else-if="playbackError" class="playback-error">{{playbackError}}</p>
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
    fileId: String,
    organizationId: String,
    // type: String
  },
  data() {
    return {
      videoId: Utils.getRandomId(''),
      // watermarkInterval: null,
      SessionService: null,
      WatermarkService: null,
      keyboardHandler: null,
      playbackError: null,
    }
  },
  watch: {
    src() {
      this.destroy();
      this.init();
    },
    fileId() {
      this.destroy();
      this.init();
    },
    organizationId() {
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
    async init() {
      const { elVideo } = this.$refs;
      if (!elVideo) return;

      this.initWatchSession();
      if (this.useWterMark) {
        this.WatermarkService = new VideoTagWatermarkService(this.$refs.elVideo, this.$refs.elContainer, this.loggedUser.email || this.watermarkMsg.split('|').join('</p><p>'));
      }

      // For encrypted / yes-org: when we have fileId + organizationId but no play URL, fetch play URL first.
      let effectiveSrc = this.src;
      if (this.fileId && this.organizationId && !this.getPlayTokenFromSrc(this.src)) {
        try {
          effectiveSrc = await this.fetchPlayUrl(this.organizationId, this.fileId);
          if (!effectiveSrc) {
            this.playbackError = this.$t ? this.$t('releaseLocales.playbackError') || 'Could not load video' : 'Could not load video';
            return;
          }
        } catch (e) {
          this.playbackError = this.$t ? this.$t('releaseLocales.playbackError') || 'Could not load video' : 'Could not load video';
          return;
        }
      }

      if (!effectiveSrc) return;

      // HLS: .m3u8 or KAN-style play URL (/file/play/TOKEN — no .m3u8 in path but backend serves m3u8)
      const isHls = (this.format === 'm3u8') ||
        effectiveSrc?.split('?')[0]?.endsWith('.m3u8') ||
        (effectiveSrc && /\/file\/play\//.test(effectiveSrc));
      if (!isHls) {
        elVideo.src = effectiveSrc;
        return;
      }

      // Play URL (KAN-style): require playback session and X-Playback-Session header on every request.
      const playToken = this.getPlayTokenFromSrc(effectiveSrc);
      if (playToken) {
        this.playbackError = null;
        const sessionId = await this.fetchPlaybackSession(playToken);
        if (!sessionId) {
          this.playbackError = this.$t ? this.$t('releaseLocales.playbackAlreadyInUse') || 'Playback already in use' : 'Playback already in use';
          return;
        }
        const hls = new Hls({
          maxBufferLength: 30,
          maxMaxBufferLength: 120,
          xhrSetup: (xhr) => {
            xhr.withCredentials = true;
            xhr.setRequestHeader('X-Playback-Session', sessionId);
          }
        });
        hls.on(Hls.Events.ERROR, (event, data) => {
          if (data.fatal) {
            this.playbackError = (data.details || data.type) || 'Playback error';
          }
        });
        hls.loadSource(effectiveSrc);
        hls.attachMedia(elVideo);
        elVideo.controlsList = 'nodownload nofullscreen';
        this.hls = hls;
        return;
      }

      // HLS: never set video.src to a URL. HLS.js fetches via backend and uses MSE (Media Source
      // Extensions), so the video element gets a blob URL only — no media URL is exposed in the DOM.
      const hls = new Hls();
      hls.on(Hls.Events.ERROR, (event, data) => {
        if (data.fatal) {
          this.playbackError = (data.details || data.type) || 'Playback error';
        }
      });
      hls.loadSource(effectiveSrc);
      hls.attachMedia(elVideo);
      elVideo.controlsList = "nodownload nofullscreen"
      this.hls = hls;
    },
    async fetchPlayUrl(organizationId, fileId) {
      const base = config.baseApiUrl.replace(/\/$/, '');
      const url = `${base}/file/url/${encodeURIComponent(organizationId)}/${encodeURIComponent(fileId)}`;
      try {
        const res = await fetch(url, { method: 'GET', credentials: 'include' });
        if (!res.ok) return null;
        const data = await res.json();
        return data.url || null;
      } catch (e) {
        return null;
      }
    },
    getPlayTokenFromSrc(src) {
      if (!src || typeof src !== 'string') return null;
      const m = src.match(/\/file\/play\/([^/?]+)/);
      return m ? m[1] : null;
    },
    async fetchPlaybackSession(token) {
      const base = config.baseApiUrl.replace(/\/$/, '');
      const url = `${base}/file/play-session/${encodeURIComponent(token)}`;
      try {
        const res = await fetch(url, { method: 'GET', credentials: 'include' });
        if (res.status === 403) return null;
        if (!res.ok) return null;
        const data = await res.json();
        return data.sessionId || null;
      } catch (e) {
        return null;
      }
    },
    destroy() {
      this.hls?.destroy();
      this.hls = null;
      this.SessionService?.destroy();
      this.WatermarkService?.destroy();
      this.playbackError = null;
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