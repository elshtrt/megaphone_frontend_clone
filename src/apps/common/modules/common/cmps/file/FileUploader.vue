<template>
  <div class="file-uploader-input flex align-start_ gap10">
    <img v-if="viewAsImg" class="val-img" :title="valToShow?.name || valToShow?.title" :src="fileToShow" :alt="valToShow?.name || valToShow?.title || $t('clickToUploadFile')" @click="clickInput"/>
    <p class="p-like flex align-center" v-else-if="!fileToShow && !isLoading" @click="clickInput">{{$t('clickToUploadFile')}}</p>
    <p class="p-like flex align-center ltr text-end" v-else-if="isLoading" @click="clickInput">{{loadingMsg? loadingMsg : $t('loading') + '...'}}</p>
    <a class="p-like flex align-center" v-else target="_blanc" :href="fileToShow" :title="valToShow.name || valToShow.title">{{valToShow.name || valToShow.title}}</a>
    <div class="flex column space-between height-all gap10" v-if="!isLoading">
      <input type="file" ref="inputEl" hidden @change="uploadFile" :accept="accept"/>
      <div v-if="fileToShow" class="text-ph"></div>
      <button @click.prevent.stop="clickInput" class="btn big primary_">{{$t('chooseFile')}}</button>
      <button v-if="fileToShow" @click.prevent.stop="clear" :title="$t('clear')" class="btn clear underline width-content danger_ round_">
        <!-- <div v-html="svgs.x" class="svg-parrent"></div> -->
        {{$t('clear')}}
      </button>
    </div>
    <MiniLoader v-else/>
  </div>
</template>

<script>
import { fixFileSrcToThumbnail, uploadFileToServer, chunkUploadFileToServer } from '../../services/file.service';
import { alertService } from '@/apps/common/modules/common/services/alert.service';
import MiniLoader from '../MiniLoader.vue';
import { Utils } from '../../services/util.service';
import { getSvgs } from '@/assets/images/svgs';
export default {
  components: { MiniLoader },
  name: 'FileUploader',
  props: {
    value: [Object, String], // { src, title },
    accept: [String],
    viewAsImg: [Boolean],
    onlySrc: [Boolean],
    uploadFolderName: [String],
    parentData: [Object],
    onupload: [Function],
    rootItem: [Object],
  },
  data() {
    return {
      isLoading: false,
      previewSrc: '',
      loadingMsg: ''
    }
  },
  computed: {
    fileToShow() {
      return this.previewSrc || (this.valToShow? fixFileSrcToThumbnail(this.valToShow, this.rootItem) : '');
    },
    valToShow() {
      return this.onlySrc ? { src: this.value, title: Utils.cropText(this.value, 30) } : this.value;
    },
    svgs() {
      return getSvgs();
    }
  },
  methods: {
    fixFileSrcToThumbnail,
    clickInput() {
      const { inputEl } = this.$refs;
      inputEl.click();
    },
    getFileFromInput(inputEl) {
      const file = inputEl.files[0];
      return file;
    },
    getImageDimensions(file) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        
        img.onload = () => {
          const dimensions = {
            width: img.naturalWidth,
            height: img.naturalHeight
          };
          URL.revokeObjectURL(url);
          resolve(dimensions);
        };
        
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('Failed to load image'));
        };
        
        img.src = url;
      });
    },
    calculatePreviewSize(originalWidth, originalHeight, percentage = 0.1) {
      // Calculate new dimensions maintaining aspect ratio
      let newWidth = Math.round(originalWidth * percentage);
      let newHeight = Math.round(originalHeight * percentage);
      
      // Set minimum and maximum dimensions
      const minWidth = 150;
      const minHeight = 150;
      const maxWidth = 800;
      const maxHeight = 600;
      
      // If calculated size is too small, use minimum dimensions while maintaining aspect ratio
      // BUT only if the original image is larger than minimum (no upscaling)
      if ((newWidth < minWidth || newHeight < minHeight) && 
          (originalWidth >= minWidth || originalHeight >= minHeight)) {
        const aspectRatio = originalWidth / originalHeight;
        if (aspectRatio > 1) {
          // Landscape: width is larger
          newWidth = minWidth;
          newHeight = Math.round(minWidth / aspectRatio);
        } else {
          // Portrait or square: height is larger or equal
          newHeight = minHeight;
          newWidth = Math.round(minHeight * aspectRatio);
        }
      }
      
      // If calculated size is too large, use maximum dimensions while maintaining aspect ratio
      if (newWidth > maxWidth || newHeight > maxHeight) {
        const aspectRatio = originalWidth / originalHeight;
        if (aspectRatio > 1) {
          // Landscape: width is larger
          newWidth = maxWidth;
          newHeight = Math.round(maxWidth / aspectRatio);
        } else {
          // Portrait or square: height is larger or equal
          newHeight = maxHeight;
          newWidth = Math.round(maxHeight * aspectRatio);
        }
      }
      
      // If original image is smaller than minimum, keep original size (no upscaling)
      if (originalWidth < minWidth && originalHeight < minHeight) {
        newWidth = originalWidth;
        newHeight = originalHeight;
      }
      
      return { width: newWidth, height: newHeight };
    },
    async optimizePreviewSize(file, originalPreviewSrc) {
      try {
        // Get image dimensions asynchronously (non-blocking)
        const dimensions = await this.getImageDimensions(file);
        
        // Calculate optimized size (10% of original, with smart minimum sizing)
        const optimizedSize = this.calculatePreviewSize(dimensions.width, dimensions.height, 0.1);
        
        // Update previewSrc with CloudFront transformation parameters
        const baseUrl = new URL(originalPreviewSrc).origin + '/uploads' + new URL(originalPreviewSrc).pathname;
        this.previewSrc = `${baseUrl}?format=webp&width=${optimizedSize.width}&height=${optimizedSize.height}`;
      } catch (error) {
        console.warn('Failed to optimize preview size:', error);
        // Keep the original previewSrc if optimization fails
      }
    },
    async doUploadFile(file, uploadFolderName, parentData) {
      this.isLoading = true;
      this.loadingMsg = '';
      try {
        let lastDotIdx = file.name.lastIndexOf('.');
        if (lastDotIdx === -1) lastDotIdx = file.name.length;
        const type = file.name.substring(lastDotIdx+1);
        const originalName = file.name;
        
        const uploadedRes  = await chunkUploadFileToServer(file, uploadFolderName, parentData, ({percents, msg}) => {
          if (msg === 'encrypting') this.loadingMsg = 'Done uploding, encrypting...';
          else this.loadingMsg = `${percents.toFixed(3)}%`;
        });
        
        // Set initial previewSrc without size optimization
        if (uploadedRes.previewSrc) {
          this.previewSrc = new URL(uploadedRes.previewSrc).origin + '/uploads' + new URL(uploadedRes.previewSrc).pathname + '?format=webp';
        }
        
        // Asynchronously optimize preview size for images
        if (uploadedRes.previewSrc && ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(type.toLowerCase())) {
          this.optimizePreviewSize(file, uploadedRes.previewSrc);
        }
        
        this.loadingMsg = '';
        const newVal = { name: originalName, title: originalName, type, src: uploadedRes.src, fileId: uploadedRes.fileId };
        if (['mp4'].includes(type)) alertService.toast({type: 'safe', msg: this.$t(`videoUploadedAlert`), timeout: null});
        return newVal;
      } catch(err) {
        alertService.toast({type: 'danger', msg: `cantUploadFileError`});
        throw err;
      } finally {
        this.isLoading = false;
        this.loadingMsg = '';
      }
    },
    async uploadFile() {
      const file = this.getFileFromInput(this.$refs.inputEl);
      if (!file) return;
      const newVal = await this.doUploadFile(file, this.uploadFolderName, this.parentData);
      if (this.onupload) this.onupload(this.onlySrc? newVal.src : newVal);
      this.$emit('input', this.onlySrc? newVal.src : newVal);
    },

    clear() {
      this.previewSrc = '';
      this.$emit('input', this.onlySrc? '' : {});
    }
  }
}
</script>

<style lang="scss">
@import '@/assets/styles/global/index';
.file-uploader-input {
  .val-img {
    width: em(160px);
    height: em(110px);
    object-fit: contain;
    border: em(1px) solid var(--clr-0);

    background-color: rgb(223, 223, 223);
  }
  button {
    min-width: em(110px);
  }
  .p-like {
    // width: em(200px);
    width: em(160px);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (max-width: $small-screen-break) {
    // flex-direction: column;
    flex-wrap: wrap;
    gap: em(5px) !important;
  }
  
  .text-ph, .clear {
    height: 1em;
  }
}
</style>