export type TicketStatus = "NOVO" | "U_PRIPREMI" | "GOTOVO";

export type Ticket = {
  id: number;
  narudzba_id: number;
  ime_stola: string;
  jelo_id: number;
  jelo_naziv: string;
  kolicina: number;
  status: TicketStatus;
  created_at: string;
};