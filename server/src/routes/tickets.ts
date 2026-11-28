import { Router } from "express";
import * as tickets from "../tickets/service.js";

export const apiRouter = Router();

apiRouter.get("/stats", async (_req, res) => {
  res.json(await tickets.getDashboardStats());
});

apiRouter.get("/tickets", async (req, res) => {
  res.json(await tickets.listTickets(req.query));
});

apiRouter.post("/tickets", async (req, res) => {
  const ticket = await tickets.createTicket(req.body, "web");
  res.status(201).json(ticket);
});

apiRouter.get("/tickets/:id", async (req, res) => {
  res.json(await tickets.getTicket(req.params.id));
});

apiRouter.patch("/tickets/:id", async (req, res) => {
  res.json(await tickets.updateTicket(req.params.id, req.body));
});

apiRouter.delete("/tickets/:id", async (req, res) => {
  res.json(await tickets.deleteTicket(req.params.id));
});
