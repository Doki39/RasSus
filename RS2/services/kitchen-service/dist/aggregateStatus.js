"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.aggregateNarudzbaStatus = aggregateNarudzbaStatus;
function aggregateNarudzbaStatus(tickets) {
    if (tickets.length === 0) {
        return "POSLANO";
    }
    if (tickets.length === 1) {
        const status = tickets[0].status;
        if (status === "GOTOVO") {
            return "GOTOVO";
        }
        if (status === "U_PRIPREMI") {
            return "U_PRIPREMI";
        }
        return "PREDANO";
    }
    if (tickets.every((t) => t.status === "GOTOVO")) {
        return "GOTOVO";
    }
    if (tickets.some((t) => t.status === "U_PRIPREMI" || t.status === "GOTOVO")) {
        return "U_PRIPREMI";
    }
    return "PREDANO";
}
