import type { ProjectDataset } from "../shared/projectDatasetStore";
import { listPolygonAnnotations } from "../shared/projectDatasetStore";
import type { DatasetAnalyticsData } from "./DatasetAnalyticsView";

function median(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    const lo = sorted[mid - 1];
    const hi = sorted[mid];
    if (lo === undefined || hi === undefined) return 0;
    return (lo + hi) / 2;
  }
  return sorted[mid] ?? 0;
}

function megapixels(w: number, h: number): number {
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / 1_000_000;
}

function sizeBucketLabel(mp: number): string {
  if (mp < 0.25) return "tiny";
  if (mp < 0.5) return "small";
  if (mp < 1) return "medium";
  if (mp < 2) return "large";
  return "jumbo";
}

function aspectRatioLabel(ratio: number): string {
  if (ratio < 0.9) return "tall";
  if (ratio > 1.1) return "wide";
  return "square";
}

export function buildDatasetAnalytics(dataset: ProjectDataset, datasetId: string): DatasetAnalyticsData {
  const { images, annotationsByImageId } = dataset;

  const classMap = new Map<
    string,
    { name: string; count: number; train: number; valid: number; test: number }
  >();

  const annotationCountsPerImage: number[] = [];
  const megapixelList: number[] = [];
  const widthList: number[] = [];
  const heightList: number[] = [];

  let annotationCount = 0;
  let missingAnnotations = 0;
  let nullExamples = 0;

  for (const img of images) {
    const annotations = listPolygonAnnotations(annotationsByImageId[img.id]);
    const count = annotations.length;
    annotationCountsPerImage.push(count);
    annotationCount += count;

    if (count === 0) {
      if (img.annotated) nullExamples += 1;
      else missingAnnotations += 1;
    }

    const first = annotations[0];
    if (first?.original_width && first?.original_height) {
      widthList.push(first.original_width);
      heightList.push(first.original_height);
      megapixelList.push(megapixels(first.original_width, first.original_height));
    }

    for (const ann of annotations) {
      const label = ann.value.polygonlabels?.[0] ?? "unknown";
      const existing = classMap.get(label) ?? {
        name: label,
        count: 0,
        train: 0,
        valid: 0,
        test: 0,
      };
      existing.count += 1;
      existing.train += 1;
      classMap.set(label, existing);
    }
  }

  const imageCount = images.length;
  const classCount = classMap.size;
  const avgAnnotationsPerImage = imageCount > 0 ? annotationCount / imageCount : 0;

  const sortedMp = [...megapixelList].sort((a, b) => a - b);
  const sortedW = [...widthList].sort((a, b) => a - b);
  const sortedH = [...heightList].sort((a, b) => a - b);

  const avgImageSizeMP =
    megapixelList.length > 0
      ? megapixelList.reduce((s, v) => s + v, 0) / megapixelList.length
      : 0;
  const minImageSizeMP = sortedMp[0] ?? 0;
  const maxImageSizeMP = sortedMp[sortedMp.length - 1] ?? 0;
  const medianWidth = Math.round(median(sortedW));
  const medianHeight = Math.round(median(sortedH));
  const medianRatioValue =
    medianWidth > 0 && medianHeight > 0 ? medianWidth / medianHeight : 1;
  const medianRatio: DatasetAnalyticsData["medianRatio"] =
    medianRatioValue < 0.9 ? "tall" : medianRatioValue > 1.1 ? "wide" : "square";

  const sizeBuckets = new Map<string, number>();
  for (const mp of megapixelList) {
    const label = sizeBucketLabel(mp);
    sizeBuckets.set(label, (sizeBuckets.get(label) ?? 0) + 1);
  }
  const sizeDenom = megapixelList.length || 1;
  const sizes = [...sizeBuckets.entries()].map(([label, count]) => ({
    label,
    count,
    percentage: (count / sizeDenom) * 100,
  }));

  const ratioBuckets = new Map<string, number>();
  for (let i = 0; i < widthList.length; i++) {
    const w = widthList[i];
    const h = heightList[i];
    if (w === undefined || h === undefined) continue;
    const label = aspectRatioLabel(w / (h || 1));
    ratioBuckets.set(label, (ratioBuckets.get(label) ?? 0) + 1);
  }
  const ratioDenom = widthList.length || 1;
  const aspectRatios = [...ratioBuckets.entries()].map(([label, count]) => ({
    label,
    count,
    percentage: (count / ratioDenom) * 100,
  }));

  const histMap = new Map<number, number>();
  for (const c of annotationCountsPerImage) {
    histMap.set(c, (histMap.get(c) ?? 0) + 1);
  }
  const maxAnnot = Math.max(0, ...annotationCountsPerImage);
  const annotationHistogram = Array.from({ length: maxAnnot + 1 }, (_, i) => ({
    annotationCount: i,
    frequency: histMap.get(i) ?? 0,
  }));

  const classes = [...classMap.values()].sort((a, b) => b.count - a.count);

  return {
    datasetId,
    generatedAt: new Date().toLocaleString(),
    imageCount,
    annotationCount,
    avgAnnotationsPerImage,
    classCount,
    missingAnnotations,
    nullExamples,
    avgImageSizeMP,
    minImageSizeMP,
    maxImageSizeMP,
    medianWidth,
    medianHeight,
    medianRatio,
    classes,
    sizes,
    aspectRatios,
    annotationHistogram,
    heatmap: null,
    scatterPoints: [],
  };
}
