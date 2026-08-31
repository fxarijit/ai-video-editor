import { SelfieSegmentation } from '@mediapipe/selfie_segmentation';

export class BackgroundRemovalEngine {
  private segmenter: SelfieSegmentation;
  public mode: 'off' | 'transparent' | 'greenscreen' = 'off';

  constructor(private onFrameProcessed: (results: any) => void) {
    this.segmenter = new SelfieSegmentation({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`,
    });

    this.segmenter.setOptions({
      modelSelection: 1,
      selfieMode: false,
    });

    this.segmenter.onResults((results) => {
      this.onFrameProcessed(results);
    });
  }

  public async sendFrame(videoElement: HTMLVideoElement) {
    if (this.mode !== 'off') {
      await this.segmenter.send({ image: videoElement });
    }
  }

  public renderToCanvas(ctx: CanvasRenderingContext2D, results: any, width: number, height: number) {
    ctx.save();
    ctx.clearRect(0, 0, width, height);

    if (this.mode === 'greenscreen') {
      ctx.fillStyle = '#00FF00';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(results.segmentationMask, 0, 0, width, height);

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(results.image, 0, 0, width, height);

    ctx.restore();
  }
}
