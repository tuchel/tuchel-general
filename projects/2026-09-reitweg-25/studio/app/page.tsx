import StudioApp from '@/studio/components/app';
import {chatGPTSignInPath} from './chatgpt-auth';
import {isStudioOwner} from '@/studio/lib/server-store';
export const dynamic='force-dynamic';
export default async function Page(){return <StudioApp canEdit={await isStudioOwner()} signInHref={chatGPTSignInPath('/')}/>;}
