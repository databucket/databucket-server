import AccessProvider from "../../context/access/AccessProvider";
import React from "react";
import ProjectData from "./_ProjectData";
import LinkedProject from "./LinkedProject";

// /project/<id>, /project/<id>/bucket/<name>, /project/<id>/bucket/<name>/data/<row id>[/<JSON path>]
export default function ProjectDataWrapper() {

    return (<LinkedProject><AccessProvider> <ProjectData/> </AccessProvider></LinkedProject>);
}
