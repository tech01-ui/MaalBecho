// Starter blocks offered in the editor dialog. A test checks that every one passes the sanitiser untouched.
export const TEMPLATES = [
  {
    id: 'callout', label: 'Callout box',
    html: `<div style="background-color:#faf7f2;border-left:4px solid #ed8136;padding:18px 22px;border-radius:8px">
  <h3 style="margin:0 0 8px 0;color:#12283d;font-size:20px">Key takeaway</h3>
  <p style="margin:0;color:#12283d">One or two sentences that sum up the main point of this section.</p>
</div>`,
  },
  {
    id: 'stats', label: 'Three stat cards',
    html: `<div style="display:flex;flex-wrap:wrap;gap:16px">
  <div style="flex:1 1 180px;background-color:#12283d;color:#ffffff;padding:20px;border-radius:12px;text-align:center">
    <div style="font-size:36px;font-weight:700;color:#ed8136">3x</div>
    <div style="font-size:15px">more distributor enquiries</div>
  </div>
  <div style="flex:1 1 180px;background-color:#12283d;color:#ffffff;padding:20px;border-radius:12px;text-align:center">
    <div style="font-size:36px;font-weight:700;color:#ed8136">45 days</div>
    <div style="font-size:15px">to the first new dealer</div>
  </div>
  <div style="flex:1 1 180px;background-color:#12283d;color:#ffffff;padding:20px;border-radius:12px;text-align:center">
    <div style="font-size:36px;font-weight:700;color:#ed8136">28</div>
    <div style="font-size:15px">cities covered</div>
  </div>
</div>`,
  },
  {
    id: 'table', label: 'Comparison table',
    html: `<table style="width:100%;border-collapse:collapse">
  <thead>
    <tr>
      <th style="background-color:#faf7f2;padding:10px 12px;text-align:left;border:1px solid #dce3e8">Option</th>
      <th style="background-color:#faf7f2;padding:10px 12px;text-align:left;border:1px solid #dce3e8">Best for</th>
      <th style="background-color:#faf7f2;padding:10px 12px;text-align:left;border:1px solid #dce3e8">Cost</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Trade fairs</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Meeting many dealers at once</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">High</td>
    </tr>
    <tr>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Online listings</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Steady inbound enquiries</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Low</td>
    </tr>
  </tbody>
</table>`,
  },
  {
    id: 'cta', label: 'Call-to-action box',
    html: `<div style="background-color:#12283d;padding:28px;border-radius:14px;text-align:center">
  <h3 style="margin:0 0 10px 0;color:#ffffff;font-size:24px">Want more distributors?</h3>
  <p style="margin:0 0 18px 0;color:#dce3e8">Talk to our team about a plan for your business.</p>
  <a href="https://maalbecho.com/" style="display:inline-block;background-color:#ed8136;color:#12283d;padding:12px 24px;border-radius:7px;font-weight:700;text-decoration:none">Talk to us</a>
</div>`,
  },
];
