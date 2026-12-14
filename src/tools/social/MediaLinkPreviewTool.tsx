import { useSearchParams } from 'react-router-dom';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { SocialLinkProcessor } from '../../components/social/SocialLinkProcessor';
import type { ToolWorkspaceProps } from '../../types/tool';

export default function MediaLinkPreviewTool({ tool }: ToolWorkspaceProps) {
  const [searchParams] = useSearchParams();
  const initialParam = searchParams.get('url') ?? '';

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <SocialLinkProcessor initialUrl={initialParam} idPrefix="media-link-preview" />
      }
    />
  );
}
