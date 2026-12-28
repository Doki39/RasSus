export type TicketStatus = "NOVO" | "U_PRIPREMI" | "GOTOVO";

export type TicketStavka = {
  jeloId: number;
  naziv: string;
  kolicina: number;
};

export type Ticket = {
  id: number;
  narudzba_id: number;
  ime_stola: string;
  stavke: TicketStavka[];
  status: TicketStatus;
  created_at: string;
};