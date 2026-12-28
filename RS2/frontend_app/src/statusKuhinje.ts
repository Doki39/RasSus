import type { StatusKuhinje } from "./types";

export function oznakaStatusaKuhinje(status: StatusKuhinje): string {
  switch (status) {
    case "POSLANO":
      return "Poslano";
    case "PREDANO":
      return "Predano u kuhinji";
    case "U_PRIPREMI":
      return "U pripremi";
    case "GOTOVO":
      return "Gotovo";
    default:
      return status;
  }
}

export function klasaStatusaKuhinje(status: StatusKuhinje): string {
  switch (status) {
    case "POSLANO":
      return "status-poslano";
    case "PREDANO":
      return "status-predano";
    case "U_PRIPREMI":
      return "status-pripremi";
    case "GOTOVO":
      return "status-gotovo";
    default:
      return "status-predano";
  }
}