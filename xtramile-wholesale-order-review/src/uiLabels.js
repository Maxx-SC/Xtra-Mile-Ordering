// Display labels are independent of persisted filter values and action keys.
// Keep proper names, product SKUs, addresses and server data untouched.
const labels = {
 'All dates':'All Dates','This week':'This Week','Next week':'Next Week','Last week':'Last Week',
 'Last 30 days':'Last 30 Days','Custom range':'Custom Range','All brands':'All Brands',
 'Order issue':'Order Issue','Product question':'Product Question','Account help':'Account Help',
 'New releases':'New Releases','Follow Up On Samples':'Follow Up on Samples',
 'Follow Up On Payment':'Follow Up on Payment','Suggest New Flavor Or Brand':'Suggest New Flavor or Brand',
 'Light monochrome':'Light Monochrome','Dark monochrome':'Dark Monochrome'
}
export const uiLabel = value => Object.hasOwn(labels,value) ? labels[value] : value
