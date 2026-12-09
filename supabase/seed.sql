insert into public.trees (tag, species, location, latitude, longitude, planted_on, status, notes) values
('TREE-001','Neem','Academic Block',27.6052,77.5948,'2025-07-12','Healthy','Growing well near the main entrance.'),
('TREE-002','Peepal','Library Area',27.6058,77.5961,'2025-08-03','Needs attention','Leaves appear dry; inspect soil moisture.'),
('TREE-003','Jamun','Hostel Area',27.6042,77.5972,'2025-06-21','Healthy','Regular watering.'),
('TREE-004','Gulmohar','Sports Ground',27.6036,77.5937,'2025-09-10','Healthy','New sapling.'),
('TREE-005','Ashoka','Administrative Block',27.6065,77.5942,'2025-05-18','Dead','Marked for replacement review.'),
('TREE-006','Amaltas','Parking Area',27.6029,77.5956,'2025-10-02','Needs attention','Follow-up inspection required.')
on conflict do nothing;

insert into public.care_visits (tree_id, person_name, visit_date, action, note)
select t.id, v.person, v.d::date, v.action, v.note
from (values
 ('TREE-001','Riya Sharma','2026-12-02','Watering','Watered and checked soil moisture.'),
 ('TREE-002','Amit Kumar','2026-12-03','Inspection','Leaves look dry; follow-up needed.'),
 ('TREE-003','Riya Sharma','2026-12-05','Watering','Routine watering completed.')
) as v(tag, person, d, action, note)
join public.trees t on t.tag = v.tag;

insert into public.care_schedules (tree_id, assigned_to, due_date, action, status, note)
select t.id, s.who, s.d::date, s.action, s.status, s.note
from (values
 ('TREE-002','Amit Kumar','2026-12-10','Inspect soil and leaves','Pending','Check moisture before watering.'),
 ('TREE-001','Riya Sharma','2026-12-11','Watering','Pending','Routine care.'),
 ('TREE-006','Amit Kumar','2026-12-08','Health inspection','Completed','Inspection recorded.')
) as s(tag, who, d, action, status, note)
join public.trees t on t.tag = s.tag;