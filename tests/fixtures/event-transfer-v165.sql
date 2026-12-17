-- Existing Development function, copied from the provided read-only schema inspection, isolated tests only.
CREATE OR REPLACE FUNCTION public.nqt_event_transfer(p_stockist uuid, p_event uuid, p_quantity integer, p_actor uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_event public.street_dawa_events%ROWTYPE; v_stockist public.stockists%ROWTYPE;
BEGIN
 IF p_quantity IS NULL OR p_quantity<1 OR p_quantity>10000 THEN RETURN 'INVALID_QUANTITY'; END IF;
 SELECT * INTO v_event FROM public.street_dawa_events WHERE id=p_event FOR UPDATE;
 IF NOT FOUND THEN RETURN 'EVENT_NOT_FOUND'; END IF;
 IF NOT (v_event.status::text IN ('PLANNED','ACTIVE') OR
    (v_event.status::text='CLOSED' AND EXISTS (
      SELECT 1 FROM public.quran_requests
      WHERE event_id=p_event AND method='STREET_DAWA' AND status IN ('ASSIGNED','CONTACTED')
    ))) THEN RETURN 'EVENT_NOT_ELIGIBLE'; END IF;
 SELECT * INTO v_stockist FROM public.stockists WHERE id=p_stockist FOR UPDATE;
 IF NOT FOUND OR NOT v_stockist.active THEN RETURN 'STOCKIST_NOT_ACTIVE'; END IF;
 IF v_stockist.on_hand-v_stockist.reserved<p_quantity THEN RETURN 'INSUFFICIENT_STOCK'; END IF;
 IF v_event.on_hand>1000000-p_quantity THEN RETURN 'EVENT_CAPACITY_EXCEEDED'; END IF;
 UPDATE public.stockists SET on_hand=on_hand-p_quantity WHERE id=p_stockist;
 UPDATE public.street_dawa_events SET on_hand=on_hand+p_quantity WHERE id=p_event;
 INSERT INTO public.inventory_movements(stockist_id,kind,quantity,performed_by,note)
 VALUES(p_stockist,'TRANSFER_OUT'::public.movement_kind,-p_quantity,p_actor,'Street Dawa transfer to event '||p_event::text);
 INSERT INTO public.inventory_movements(event_id,kind,quantity,performed_by,note)
 VALUES(p_event,'TRANSFER_IN'::public.movement_kind,p_quantity,p_actor,'Transferred from stockist '||p_stockist::text);
 INSERT INTO public.activity_audit(actor_staff_id,action,target_type,target_id,details)
 VALUES(p_actor,'EVENT_STOCK_TRANSFER','street_dawa_event',p_event,
        jsonb_build_object('source_stockist_id',p_stockist,'quantity',p_quantity));
 RETURN 'OK';
END $function$;
GRANT SELECT ON public.stockists TO localhost_access;
GRANT INSERT (actor_staff_id,action,target_type,target_id,details) ON public.activity_audit TO localhost_access;
GRANT USAGE ON SEQUENCE public.activity_audit_id_seq TO localhost_access;
GRANT EXECUTE ON FUNCTION public.nqt_event_transfer(uuid,uuid,integer,uuid) TO localhost_access;
