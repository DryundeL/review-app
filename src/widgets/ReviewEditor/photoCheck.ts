import { createContext } from "react";

/** True after the server refused a photo: each photo then checks that its file still exists. */
export const PhotoCheckContext = createContext(false);
