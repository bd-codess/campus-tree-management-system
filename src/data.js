export const initialTrees = [
  {id:'t1',tag:'TREE-001',species:'Neem',location:'Academic Block',plantedOn:'2025-07-12',status:'Healthy',lat:27.6052,lng:77.5948,notes:'Growing well near the main entrance.',photo:'',createdAt:'2025-07-12'},
  {id:'t2',tag:'TREE-002',species:'Peepal',location:'Library Area',plantedOn:'2025-08-03',status:'Needs attention',lat:27.6058,lng:77.5961,notes:'Leaves appear dry; inspect soil moisture.',photo:'',createdAt:'2025-08-03'},
  {id:'t3',tag:'TREE-003',species:'Jamun',location:'Hostel Area',plantedOn:'2025-06-21',status:'Healthy',lat:27.6042,lng:77.5972,notes:'Regular watering.',photo:'',createdAt:'2025-06-21'},
  {id:'t4',tag:'TREE-004',species:'Gulmohar',location:'Sports Ground',plantedOn:'2025-09-10',status:'Healthy',lat:27.6036,lng:77.5937,notes:'New sapling.',photo:'',createdAt:'2025-09-10'},
  {id:'t5',tag:'TREE-005',species:'Ashoka',location:'Administrative Block',plantedOn:'2025-05-18',status:'Dead',lat:27.6065,lng:77.5942,notes:'Marked for replacement review.',photo:'',createdAt:'2025-05-18'},
  {id:'t6',tag:'TREE-006',species:'Amaltas',location:'Parking Area',plantedOn:'2025-10-02',status:'Needs attention',lat:27.6029,lng:77.5956,notes:'Follow-up inspection required.',photo:'',createdAt:'2025-10-02'}
];
export const initialVisits = [
  {id:'v1',treeId:'t1',person:'Riya Sharma',date:'2026-12-02',action:'Watering',note:'Watered and checked soil moisture.'},
  {id:'v2',treeId:'t2',person:'Amit Kumar',date:'2026-12-03',action:'Inspection',note:'Leaves look dry; follow-up needed.'},
  {id:'v3',treeId:'t3',person:'Riya Sharma',date:'2026-12-05',action:'Watering',note:'Routine watering completed.'}
];
export const initialSchedules = [
  {id:'s1',treeId:'t2',assignedTo:'Amit Kumar',dueDate:'2026-12-10',action:'Inspect soil and leaves',status:'Pending',note:'Check moisture before watering.'},
  {id:'s2',treeId:'t1',assignedTo:'Riya Sharma',dueDate:'2026-12-11',action:'Watering',status:'Pending',note:'Routine care.'},
  {id:'s3',treeId:'t6',assignedTo:'Amit Kumar',dueDate:'2026-12-08',action:'Health inspection',status:'Completed',note:'Inspection recorded.'}
];
export const users = [
  {email:'faculty@campus.demo',password:'demo123',name:'Dr. Meera Sharma',role:'Faculty Coordinator'},
  {email:'gardener@campus.demo',password:'demo123',name:'Amit Kumar',role:'Gardener'},
  {email:'volunteer@campus.demo',password:'demo123',name:'Riya Sharma',role:'Volunteer'}
];