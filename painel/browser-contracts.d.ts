
interface HailProject {key:string;name:string;displayName?:string;scope?:string|null}
interface Window {
 detachAxelInline?:()=>void;
 mountAxelInline?:(target:Element)=>Promise<void>;
 openAxelPreview:()=>Promise<void>;
 openProjectReferences:(key:string,name:string)=>void;
}
type DashboardProjectForm=HTMLFormElement & { elements: {dir:HTMLInputElement;name:HTMLInputElement;session:HTMLInputElement} };
type DashboardRoadmapStage={id:string;line:number;endLine:number;title:string;number:number;total:number};
type DashboardAudio={key:string;abort:AbortController;clipped?:boolean;provider?:string|null;url?:string;player?:HTMLAudioElement;ready?:boolean;};
