-- Invalidate both branch rosters after a change, without sharing identity or coordinates.
CREATE FUNCTION courier_roster_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  branch text;
  previous_branch text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    previous_branch := OLD."branchId";
  END IF;
  FOR branch IN SELECT DISTINCT unnest(ARRAY[previous_branch, NEW."branchId"]) LOOP
    IF branch IS NOT NULL THEN
      PERFORM pg_notify('uzbite_order_changes', json_build_object(
        'orderId','roster','restaurantId',branch,'userId','roster',
        'kind','delivery','position',true,'demo',false)::text);
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER courier_roster_change AFTER INSERT OR UPDATE OF "branchId","shiftAt",review,transport,available
ON "CourierProfile" FOR EACH ROW EXECUTE FUNCTION courier_roster_changed();
