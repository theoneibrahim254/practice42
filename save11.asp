<% 
Dim name, phone 
name = Request.Form("name") 
phone = Request.Form("phone") 
Dim conn, sql 
Set conn = Server.CreateObject("ADODB.Connection") 

conn.Open "Provider=Microsoft.ACE.OLEDB.16.0;Data Source=" & Server.MapPath("studentdbase2.accdb") 
sql = "INSERT INTO contact ([name], [phone]) VALUES ('" & name & "', '" & phone & "')" 
conn.Execute sql 
conn.Close 
Set conn = Nothing 
Response.Write "Data saved successfully!" 
%> 