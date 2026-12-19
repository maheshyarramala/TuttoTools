import type { ToolWorkspaceProps } from '../../types/tool';
import CreativeStudioCanvasTool from './CreativeStudioCanvasTool';
import YouTubeThumbnailStudio from './thumbnail/YouTubeThumbnailStudio';

export default function CreativeStudioTool({ tool }: ToolWorkspaceProps) {
  if (tool.slug === 'youtube-thumbnail-maker') {
    return <YouTubeThumbnailStudio tool={tool} />;
  }
  return <CreativeStudioCanvasTool tool={tool} />;
}
